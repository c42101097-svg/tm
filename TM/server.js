const express = require('express');
const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode');

const app = express();
app.use(express.json());

// كلمة سر خاصة بك لحماية الرابط الخاص بك من المتطفلين (لا تنساها)
const MY_SECRET_KEY = "Fes2024_PrayerBot"; 

let qrCodeData = "";
let isConnected = false;

// 1. تهيئة عميل واتساب (مع إعدادات مخصصة للخوادم السحابية مثل Render)
const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: { 
        headless: true,
        args: [
            '--no-sandbox', 
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-accelerated-2d-canvas',
            '--no-first-run',
            '--no-zygote',
            '--single-process',
            '--disable-gpu'
        ] 
    }
});

client.on('qr', async (qr) => {
    // تحويل كود QR إلى صورة لعرضها في صفحة HTML
    qrCodeData = await qrcode.toDataURL(qr);
    isConnected = false;
    console.log("كود QR جديد متاح للمسح.");
});

client.on('ready', () => {
    isConnected = true;
    qrCodeData = "";
    console.log("تم ربط الواتساب بنجاح!");
});

client.on('disconnected', () => {
    isConnected = false;
    console.log("تم فصل الواتساب، يرجى مسح الكود من جديد.");
});

// بدء تشغيل عميل واتساب
client.initialize();

// ==========================================
// 2. واجهة HTML (الصفحة التي ستمسح منها الكود)
// ==========================================
app.get('/', (req, res) => {
    const html = `
    <!DOCTYPE html>
    <html lang="ar" dir="rtl">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>لوحة تحكم بوت الصلاة</title>
        <style>
            body { font-family: Tahoma, sans-serif; background: #111; color: white; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; margin: 0; }
            .container { background: #222; padding: 30px; border-radius: 10px; text-align: center; border: 2px solid #25D366; }
            h1 { color: #25D366; }
            img { margin: 20px 0; border: 10px solid white; border-radius: 10px; max-width: 300px; }
            .status { font-size: 20px; font-weight: bold; margin-top: 20px; }
            .connected { color: #25D366; }
            .waiting { color: #f39c12; }
            .footer { margin-top: 20px; font-size: 12px; color: #777; }
        </style>
        <script>
            // تحديث الصفحة تلقائياً كل 3 ثواني لجلب أحدث QR أو حالة
            if (!${isConnected}) {
                setInterval(() => { window.location.reload(); }, 3000);
            }
        </script>
    </head>
    <body>
        <div class="container">
            <h1>🕌 بوت مواقيت الصلاة</h1>
            ${isConnected 
                ? '<div class="status connected">✅ تم الربط بنجاح! البوت جاهز للعمل.</div><p>يمكنك الآن إغلاق هذه الصفحة.</p>' 
                : `<div class="status waiting">⏳ في انتظار مسح الكود...</div>
                   ${qrCodeData ? `<img src="${qrCodeData}" alt="QR Code">` : '<p>جاري توليد الكود، يرجى الانتظار...</p>'}`
            }
            <div class="footer">مدعوم بواسطة Node.js & Render</div>
        </div>
    </body>
    </html>
    `;
    res.send(html);
});

// ==========================================
// 3. رابط الـ API الخاص بك (URL) لاستقبال الأوامر
// ==========================================
app.post('/api/send-message', async (req, res) => {
    const { secret, phone, message } = req.body;

    // حماية الرابط من أي وصول غير مصرح به
    if (secret !== MY_SECRET_KEY) {
        return res.status(403).json({ error: "غير مصرح لك!" });
    }

    if (!isConnected) {
        return res.status(500).json({ error: "الواتساب غير متصل بالخادم. يرجى مسح الـ QR." });
    }

    if (!phone || !message) {
        return res.status(400).json({ error: "رقم الهاتف أو الرسالة مفقودة." });
    }

    try {
        // تنسيق الرقم (إزالة رمز الزائد + وإضافة صيغة الواتساب @c.us)
        const chatId = phone.replace('+', '') + "@c.us";
        await client.sendMessage(chatId, message);
        console.log(`تم إرسال الرسالة إلى ${phone}`);
        res.json({ success: true, message: "تم إرسال الرسالة بنجاح!" });
    } catch (error) {
        console.error("خطأ في إرسال الرسالة:", error);
        res.status(500).json({ error: error.message });
    }
});

// ==========================================
// 4. تشغيل الخادم
// ==========================================
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`🚀 خادم الواتساب يعمل على المنفذ ${PORT}`);
});
