import "./globals.css";

export const metadata = {
  title: "Padel Roster",
  description: "Book padel sessions with your group — no login required.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-gray-50 text-gray-900">
        <div className="mx-auto max-w-2xl px-4 pb-24 pt-6">{children}</div>
      </body>
    </html>
  );
}
