import { Link } from "wouter";
import Header from "@/components/layout/Header";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-2xl mx-auto px-4 py-24 text-center">
        <div className="text-5xl mb-4">🙏</div>
        <h1 className="text-2xl font-bold mb-2" style={{ fontFamily: "'Clash Display', sans-serif" }}>Page not found</h1>
        <p className="text-muted-foreground mb-6">That page doesn't exist.</p>
        <Link href="/">
          <button className="text-blue-400 hover:underline text-sm">Back to PrayerHub</button>
        </Link>
      </main>
    </div>
  );
}
