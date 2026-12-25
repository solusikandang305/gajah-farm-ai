import os
import logging
from fastapi import FastAPI, Request
from telegram import Update
from telegram.ext import (
    Application,
    MessageHandler,
    ContextTypes,
    filters,
)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

TOKEN = os.getenv("TELEGRAM_BOT_TOKEN")

if not TOKEN:
    raise RuntimeError("TELEGRAM_BOT_TOKEN belum diatur")

app = FastAPI()
bot_app = Application.builder().token(TOKEN).build()


async def handle_message(
    update: Update,
    context: ContextTypes.DEFAULT_TYPE
):
    message = update.effective_message

    if not message:
        return

    text = message.text or message.caption or ""

    logger.info(
        "Pesan masuk dari %s: %s",
        update.effective_chat.title if update.effective_chat else "Private",
        text
    )

    await message.reply_text(
        "Pesan diterima Gajah Farm AI. Sistem sedang mencatat data."
    )


bot_app.add_handler(
    MessageHandler(filters.ALL, handle_message)
)


@app.on_event("startup")
async def startup():
    await bot_app.initialize()
    await bot_app.start()


@app.on_event("shutdown")
async def shutdown():
    await bot_app.stop()
    await bot_app.shutdown()


@app.post("/telegram")
async def telegram_webhook(request: Request):
    data = await request.json()
    update = Update.de_json(data, bot_app.bot)
    await bot_app.process_update(update)
    return {"ok": True}


@app.get("/")
async def home():
    return {"status": "Gajah Farm AI aktif"}
