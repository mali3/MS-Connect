import express from "express";
import path from "path";
import nodemailer from "nodemailer";
import { createServer as createViteServer } from "vite";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Route for sending emails
  app.post("/api/send-email", async (req, res) => {
    try {
      const { to = "msorangeconnect@gmail.com", cc, senderEmail, subject, text } = req.body;

      const recipients = [to];
      if (cc) recipients.push(cc);
      if (senderEmail && senderEmail !== cc && senderEmail !== to) recipients.push(senderEmail);

      const smtpHost = process.env.SMTP_HOST || "smtp.gmail.com";
      const smtpPort = Number(process.env.SMTP_PORT) || 465;
      const smtpUser = process.env.SMTP_USER || "msorangeconnect@gmail.com";
      const rawPass = process.env.SMTP_PASS || "lxjn cgot kcth ijrd";
      const smtpPass = rawPass.replace(/\s+/g, "");

      if (smtpUser && smtpPass) {
        const transporter = nodemailer.createTransport({
          service: "gmail",
          auth: {
            user: smtpUser,
            pass: smtpPass,
          },
        });

        await transporter.sendMail({
          from: `"MS Connect Platform" <${smtpUser}>`,
          to: "msorangeconnect@gmail.com",
          cc: cc || senderEmail,
          subject: subject || "MS Connect Form Submission",
          text: text,
        });

        console.log(`[Email Sent via SMTP] To: msorangeconnect@gmail.com, CC: ${cc || senderEmail}`);
        res.json({ success: true, message: "Email sent successfully via SMTP" });
      } else {
        // Log submission if SMTP credentials are not set
        console.log("================ EMAIL SUBMISSION RECEIVED ================");
        console.log(`To: msorangeconnect@gmail.com`);
        console.log(`CC / Sender: ${cc || senderEmail}`);
        console.log(`Subject: ${subject}`);
        console.log(`Content:\n${text}`);
        console.log("===========================================================");

        res.json({
          success: true,
          message: "Email recorded on server and pre-filled in email client draft.",
        });
      }
    } catch (error: any) {
      console.error("Error sending email:", error);
      res.status(500).json({ success: false, error: error.message || "Failed to send email" });
    }
  });

  // Health check API
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  // Google Site Verification Route
  app.get("/googlef5dc2fbb2d37619e.html", (_req, res) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send("google-site-verification: googlef5dc2fbb2d37619e.html");
  });

  // Vite middleware for development vs production
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*all", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
