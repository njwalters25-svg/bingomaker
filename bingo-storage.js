const supabaseUrl = "https://idlihjucxernlbwkndca.supabase.co";
const supabaseAnonKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlkbGloanVjeGVybmxid2tuZGNhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA2NTc0NDAsImV4cCI6MjA5NjIzMzQ0MH0.dlbkCbpin2GhnJQgZurgUa0KZqeZx7P3pDukd1ZMFYk";
window.bingoCloud = window.supabase?.createClient(supabaseUrl, supabaseAnonKey) || null;

window.loadBingoGameList = async function (client, kind) {
  const games = [];
  let lastId = null;
  let batchSize = 10;

  try {
    while (true) {
      // Limit rows before inspecting JSON: picture-game data can be very large.
      let query = client.from("bingo_games")
        .select("id, name, updated_at, kind:data->>kind")
        .order("id", { ascending: true })
        .limit(batchSize);
      if (lastId !== null) query = query.gt("id", lastId);
      const { data, error } = await query;
      if (error) {
        if (error.code === "57014" && batchSize > 1) {
          batchSize = Math.max(1, Math.floor(batchSize / 2));
          continue;
        }
        return { data: null, error };
      }
      for (const game of data) {
        if ((game.kind === "picture-bingo") === (kind === "picture-bingo")) games.push(game);
      }
      if (data.length < batchSize) break;
      lastId = data[data.length - 1].id;
    }
    games.sort((a, b) => {
      if (a.name == null && b.name != null) return 1;
      if (b.name == null && a.name != null) return -1;
      return String(a.name ?? "").localeCompare(String(b.name ?? ""))
        || String(b.updated_at ?? "").localeCompare(String(a.updated_at ?? ""));
    });
    return { data: games, error: null };
  } catch (error) {
    return { data: null, error };
  }
};
