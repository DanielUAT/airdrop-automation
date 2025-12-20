import tls from "tls";
import crypto from "crypto";

const host = process.argv[2];
if (!host) {
  console.error("Usage: node tools/get_spki_pin.mjs <hostname>");
  process.exit(1);
}

const socket = tls.connect(
  { host, port: 443, servername: host, rejectUnauthorized: true },
  () => {
    const cert = socket.getPeerCertificate(true);
    const x509 = new crypto.X509Certificate(cert.raw);
    const spkiDer = x509.publicKey.export({ type: "spki", format: "der" });
    const hash = crypto.createHash("sha256").update(spkiDer).digest("base64");
    console.log(`sha256/${hash}`);
    socket.end();
  }
);

socket.setTimeout(8000, () => {
  console.error("TLS timeout");
  socket.destroy();
});
