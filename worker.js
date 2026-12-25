
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (!env.TELEGRAM_BOT_TOKEN) {
      return new Response("Token belum dipasang", { status: 500 });
    }

    // Mengaktifkan webhook Telegram
    if (request.method === "GET" && url.pathname === "/setup-webhook") {
      const result = await fetch(
        "https://api.telegram.org/bot" +
          env.TELEGRAM_BOT_TOKEN +
          "/setWebhook",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            url: "https://gajah-farm-ai.solusikandang.workers.dev/telegram"
          })
        }
      );

      return new Response(await result.text(), {
        headers: { "Content-Type": "application/json" }
      });
    }

    if (request.method === "GET" && url.pathname === "/") {
      return new Response("GAJAH FARM AI AKTIF");
    }

    if (request.method !== "POST" || url.pathname !== "/telegram") {
      return new Response("Not found", { status: 404 });
    }

    const update = await request.json();
    const msg = update.message || update.edited_message;

    if (!msg || !msg.text || (msg.from && msg.from.is_bot)) {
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

    await fetch(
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

    return new Response("OK");
  }
};
