// Hàm máy chủ Vercel: /api/config - cấu hình công khai cho trình duyệt (không chứa bí mật).
// GOOGLE_CLIENT_ID: mã OAuth "Web application" để đăng nhập Google (mã này công khai theo thiết kế của Google).
export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ googleClientId: process.env.GOOGLE_CLIENT_ID || null });
}
