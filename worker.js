export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/") {
      return new Response("GAJAH FARM AI AKTIF");
    }

    if (request.method !== "POST" || url.pathname !== "/telegram") {
      return new Response("Not found", { status: 404 });
    }

    if (!env.TELEGRAM_BOT_TOKEN) {
      return new Response("Token belum dipasang", { status: 500 });
    }

    let update;
    try {
      update = await request.json();
    } catch {
      return new Response("JSON tidak valid", { status: 400 });
    }

    const msg = update.message || update.edited_message;
    if (!msg || !msg.chat || !msg.text) {
      return new Response("OK");
    }

    const text = msg.text.trim();
    let reply;

    if (text.startsWith("/start")) {
      reply = "GAJAH FARM AI MONITORING siap menerima laporan.";
    } else {
      reply =
        "Laporan diterima oleh GAJAH FARM AI MONITORING.\n" +
        "Analisis AI belum diaktifkan.";
    }

    const result = await fetch(
      "https://api.telegram.org/bot" +
        env.TELEGRAM_BOT_TOKEN +
        "/sendMessage",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: msg.chat.id,
          text: reply
        })
      }
    );

    if (!result.ok) {
      return new Response("Telegram gagal mengirim balasan", {
        status: 502
      });
    }

    return new Response("OK");
  }
};
