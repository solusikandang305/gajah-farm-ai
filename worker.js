
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/") {
      return new Response("GAJAH FARM AI AKTIF");
    }

    if (request.method === "GET" && url.pathname === "/setup-webhook") {
      const r = await fetch(
        `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/setWebhook`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            url: "https://gajah-farm-ai.solusikandang.workers.dev/telegram"
          })
        }
      );
      return new Response(await r.text());
    }

    if (request.method !== "POST" || url.pathname !== "/telegram") {
      return new Response("Not found", { status: 404 });
    }

    if (!env.TELEGRAM_BOT_TOKEN || !env.OPENAI_API_KEY) {
      return new Response("Secret belum lengkap", { status: 500 });
    }

    try {
      const update = await request.json();
      const msg = update.message || update.edited_message;

      if (!msg || (msg.from && msg.from.is_bot)) {
        return new Response("OK");
      }

      const chatId = msg.chat.id;
      const text = msg.text || msg.caption || "Tolong analisis foto laporan kandang ini.";

      if (msg.text && msg.text.startsWith("/start")) {
        await sendTelegram(chatId,
          "GAJAH FARM AI siap menerima laporan teks dan foto kandang.",
          env
        );
        return new Response("OK");
      }

      let content = [
        {
          type: "input_text",
          text:
            "Kamu adalah GAJAH FARM AI, asisten analisis peternakan ayam broiler. " +
            "Analisis laporan berikut dengan teliti dalam bahasa Indonesia. " +
            "Periksa umur ayam, populasi, kematian, konsumsi pakan, BW, FCR, " +
            "dan kondisi kandang jika datanya tersedia. " +
            "Jangan mengarang angka yang tidak terlihat atau tidak diberikan. " +
            "Jika data kurang jelas, tanyakan. Bedakan fakta, dugaan, dan saran. " +
            "Jangan menetapkan diagnosis penyakit hanya dari foto. " +
            "Berikan ringkasan, temuan, dan tindakan yang disarankan.\n\n" +
            "Pesan peternak: " + text
        }
      ];

      if (msg.photo && msg.photo.length) {
        const photo = msg.photo[msg.photo.length - 1];

        const fileResponse = await fetch(
          `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/getFile?file_id=${photo.file_id}`
        );
        const fileData = await fileResponse.json();

        if (!fileData.ok) {
          throw new Error("Foto Telegram gagal diambil");
        }

        const imageResponse = await fetch(
          `https://api.telegram.org/file/bot${env.TELEGRAM_BOT_TOKEN}/${fileData.result.file_path}`
        );

        const imageBytes = new Uint8Array(await imageResponse.arrayBuffer());

        if (imageBytes.length > 8 * 1024 * 1024) {
          await sendTelegram(chatId, "Ukuran foto terlalu besar. Kirim foto lebih kecil.", env);
          return new Response("OK");
        }

        let binary = "";
        for (let i = 0; i < imageBytes.length; i += 8192) {
          binary += String.fromCharCode(...imageBytes.subarray(i, i + 8192));
        }

        const base64 = btoa(binary);
        const mime = fileData.result.file_path.endsWith(".png")
          ? "image/png"
          : "image/jpeg";

        content.push({
          type: "input_image",
          image_url: `data:${mime};base64,${base64}`,
          detail: "high"
        });
      }

      const aiResponse = await fetch(
        "https://api.openai.com/v1/responses",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${env.OPENAI_API_KEY}`
          },
          body: JSON.stringify({
            model: "gpt-6.3-astra",
            instructions:
              "Anda adalah analis teknis peternakan broiler GAJAH FARM. " +
              "Utamakan ketelitian angka dan keselamatan ternak.",
            input: [{ role: "user", content }],
            max_output_tokens: 900
          })
        }
      );

      const aiData = await aiResponse.json();

      if (!aiResponse.ok) {
        throw new Error(
          aiData.error?.message || "OpenAI gagal memproses laporan"
        );
      }

      const answer = (aiData.output || [])
        .filter(item => item.type === "message")
        .flatMap(item => item.content || [])
        .filter(item => item.type === "output_text")
        .map(item => item.text)
        .join("\n");

      if (!answer) {
        throw new Error("AI tidak menghasilkan jawaban");
      }

      await sendTelegram(chatId, answer, env);
      return new Response("OK");

    } catch (error) {
      return new Response("Gagal: " + error.message, { status: 500 });
    }
  }
};

async function sendTelegram(chatId, text, env) {
  const chunks = text.match(/[\s\S]{1,3900}/g) || ["Tidak ada jawaban."];

  for (const chunk of chunks) {
    await fetch(
      `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: chunk
        })
      }
    );
  }
}
