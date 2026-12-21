"""Validate local QA exports; never reads or writes cloud games."""
import json
import re
from pathlib import Path
from pypdf import PdfReader
import pypdfium2
import zxingcpp

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "results"
fixture = json.loads((ROOT / "fixtures/modern-praise.json").read_text())
normalize = lambda s: re.sub(r"\s+", "", s).casefold()
report = []
for brand, quantities in [("all-occasions-bingo", [50, 100, 200, 300]), ("all-occasions-printables", [100])]:
    cards = json.loads((OUT / f"{brand}-cards.json").read_text())
    edition = fixture["data"]["editions"][brand]
    for quantity in quantities:
        boards = cards[str(quantity)]
        assert len(boards) == quantity
        assert len({json.dumps(card) for card in boards}) == quantity
        for card in boards:
            assert len(card) == 25 and card.count("__FREE__") == 1
            assert len(set(card)) == 25
            assert all(item == "__FREE__" or item in fixture["data"]["currentItems"] for item in card)
        expected = [normalize("".join(item.replace(" - ", "", 1) for item in card if item != "__FREE__")) for card in boards]
        for kind, per_page in [("full", 1), ("twoUp", 2)]:
            path = OUT / f"{brand}-{quantity}-{kind}.pdf"
            pdf = PdfReader(path)
            assert len(pdf.pages) == quantity // per_page
            images = set()
            for index, page in enumerate(pdf.pages):
                wanted = "".join(expected[index * per_page:(index + 1) * per_page])
                actual = normalize(page.extract_text())
                assert actual == wanted, (path.name, index + 1, actual[:120], wanted[:120])
                for obj in page["/Resources"].get("/XObject", {}).values():
                    if obj.get_object().get("/Subtype") == "/Image":
                        images.add((obj.idnum, obj.generation))
            assert path.stat().st_size < 20_000_000
            # Header and free-square artwork are shared, not duplicated on each page.
            assert len(images) <= 4, (path.name, len(images))
            report.append({"file": path.name, "pages": len(pdf.pages), "bytes": path.stat().st_size, "uniqueImageObjects": len(images), "everyCardTextAndOrder": True})
        path = OUT / f"{brand}-{quantity}-instructions.pdf"
        pdf = PdfReader(path)
        assert len(pdf.pages) == 6
        last_links = [str(a.get_object()["/A"].get("/URI")) for a in pdf.pages[-1].get("/Annots", []) if a.get_object().get("/A")]
        assert [sum(operation == b"Do" for _, operation in pdf.pages[i].get_contents().operations) for i in [3,4]] == [42,99]
        master_text = normalize(pdf.pages[2].extract_text())
        for item in fixture["data"]["currentItems"]:
            assert normalize(item) in master_text, (path.name, "missing master song", item)
        links = [str(a.get_object()["/A"].get("/URI")) for a in pdf.pages[0].get("/Annots", []) if a.get_object().get("/A")]
        doc = pypdfium2.PdfDocument(str(path))
        decoded = sorted(result.text for result in zxingcpp.read_barcodes(doc[0].render(scale=3).to_pil()))
        expected_urls = [edition["spotifyFullUrl"], edition["spotifyPreviewUrl"]]
        if brand == "all-occasions-bingo":
            expected_urls.append("https://alloccasionsbingo.com/free/?from=pdf")
            assert expected_urls[-1] in last_links
            assert "https://alloccasionsbingo.etsy.com/" in last_links
        else:
            assert "https://alloccasionsprintables.com/save" in last_links
            assert "https://alloccasionprints.etsy.com/" in last_links
        assert decoded == sorted(expected_urls), (path.name, decoded, expected_urls)
        assert all(url in links for url in expected_urls)
        assert path.stat().st_size < 20_000_000
        report.append({"file": path.name, "pages": len(pdf.pages), "bytes": path.stat().st_size, "decodedQRs": decoded, "clickableLinks": links})
(OUT / "pdf-validation.json").write_text(json.dumps(report, indent=2))
print(f"PASS: {len(report)} PDFs; every card count, uniqueness and order; shared images; QR destinations, links and file limits.")
