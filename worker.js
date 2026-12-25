
const TELEGRAM_URL = "https://api.telegram.org";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/") {
      return new Response("GAJAH FARM AI AKTIF");
    }

    if (!env.TELEGRAM_BOT_TOKEN || !env.OPENAI_API_KEY) {
      return new Response("Secret belum lengkap", { status: 500 });
    }

    if (request.method === "GET" && url.pathname === "/setup-webhook") {
      const result = await telegram(env, "setWebhook", {
        url: "https://gajah-farm-ai.solusikandang.workers.dev/telegram"
      });
      return Response.json(result);
    }

    if (request.method !== "POST" || url.pathname !== "/telegram") {
      return new Response("Not found", { status: 404 });
    }

    let chatId = null;

    try {
      const update = await request.json();
      const msg = update.message || update.edited_message;

      if (!msg || (msg.from && msg.from.is_bot)) {
        return new Response("OK");
      }

      chatId = msg.chat.id;

      const text = msg.text || msg.caption || "";

      if (text.startsWith("/start")) {
        await sendTelegram(
          env,
          chatId,
          "GAJAH FARM AI siap menerima laporan teks dan foto kandang."
        );
        return new Response("OK");
      }

      if (!text && !msg.photo) {
        return new Response("OK");
      }

      // Beri tanda bahwa laporan sedang diproses
      await sendTelegram(env, chatId, "Laporan diterima. Sedang dianalisis...");

      const content = [{
        type: "input_text",
        text:
          "Kamu adalah GAJAH FARM AI, analis teknis peternakan ayam broiler. " +
          "Gunakan bahasa Indonesia yang jelas dan praktis. " +
          "Analisis umur ayam, populasi, kematian, pakan, BW, FCR, " +
          "ventilasi dan kondisi kandang jika datanya tersedia. " +
          "Hitung persentase kematian hanya jika populasi diketahui. " +
          "Jangan mengarang angka. Bedakan fakta dan dugaan. " +
          "Jika data kurang, tanyakan. Jangan memastikan diagnosis penyakit " +
          "hanya dari foto. Berikan ringkasan, temuan dan tindakan yang disarankan.\n\n" +
          "Laporan peternak: " + text
      }];

      // Jika pesan berisi foto, ambil foto dari Telegram
      if (msg.photo && msg.photo.length > 0) {
        const photo = msg.photo[msg.photo.length - 1];

        const fileData = await telegram(env, "getFile", {
          file_id: photo.file_id
        });

        if (!fileData.ok) {
          throw new Error("Telegram gagal mengambil foto");
        }

        const imageResponse = await fetch(
          `${TELEGRAM_URL}/file/bot${env.TELEGRAM_BOT_TOKEN}/${fileData.result.file_path}`
        );

        if (!imageResponse.ok) {
          throw new Error("Gagal mengunduh foto Telegram");
        }

        const imageBytes = new Uint8Array(
          await imageResponse.arrayBuffer()
        );

        if (imageBytes.length > 8 * 1024 * 1024) {
          throw new Error("Foto terlalu besar. Kirim foto lebih kecil.");
        }

        let binary = "";
        for (let i = 0; i < imageBytes.length; i += 8192) {
          binary += String.fromCharCode(
            ...imageBytes.subarray(i, i + 8192)
          );
        }

        const base64 = btoa(binary);
        const path = fileData.result.file_path || "";
        const mime = path.toLowerCase().endsWith(".png")
          ? "image/png"
          : "image/jpeg";

        content.push({
          type: "input_image",
          image_url: `data:${mime};base64,${base64}`,
          detail: "high"
        });
      }

      // Kirim laporan ke OpenAI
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
              "Anda adalah analis peternakan broiler GAJAH FARM. " +
              "Periksa angka dengan teliti dan jangan membuat data sendiri.",
            input: [{
              role: "user",
              content: content
            }],
            max_output_tokens: 900
          })
        }
      );

      const aiData = await aiResponse.json();

      if (!aiResponse.ok) {
        throw new Error(
          aiData.error?.message || `OpenAI error ${aiResponse.status}`
        );
      }

      const answer =
        aiData.output_text ||
        (aiData.output || [])
          .filter(item => item.type === "message")
          .flatMap(item => item.content || [])
          .filter(item => item.type === "output_text")
          .map(item => item.text)
          .join("\n");

      if (!answer) {
        throw new Error("AI tidak menghasilkan jawaban");
      }

      await sendTelegram(env, chatId, answer);
      return new Response("OK");

    } catch (error) {
      console.log("GAJAH FARM ERROR:", error.message);

      if (chatId !== null) {
        try {
          await sendTelegram(
            env,
            chatId,
            "GAGAL ANALISIS: " + error.message
          );
        } catch (telegramError) {
          console.log("TELEGRAM ERROR:", telegramError.message);
        }
      }

      return new Response("OK");
    }
  }
};

async function telegram(env, method, data) {
  const response = await fetch(
    `${TELEGRAM_URL}/bot${env.TELEGRAM_BOT_TOKEN}/${method}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    }
  );

  const result = await response.json();

  if (!response.ok || !result.ok) {
    throw new Error(result.description || "Telegram API gagal");
  }

  return result;
}

async function sendTelegram(env, chatId, text) {
  const chunks = text.match(/[\s\S]{1,3900}/g) || ["Tidak ada jawaban."];

  for (const chunk of chunks) {
    await telegram(env, "sendMessage", {
      chat_id: chatId,
      text: chunk
    });
  }
}

