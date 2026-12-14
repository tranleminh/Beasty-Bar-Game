import { GAME_TITLE, GAME_VERSION } from "@game/shared";

export default function App() {
  return (
    <main className="min-h-dvh flex flex-col items-center justify-center p-6 text-center">
      <div className="border-4 border-amber-400 bg-red-950/90 px-8 py-6 shadow-[6px_6px_0_0_#000]">
        <h1 className="text-5xl text-amber-300 tracking-wide">{GAME_TITLE}</h1>
        <p className="mt-3 text-2xl text-amber-100">
          Phiên bản v{GAME_VERSION} — Kiểm tra dấu tiếng Việt &amp; Pixel UI
        </p>
        <div className="mt-5 inline-block border-2 border-amber-300 bg-amber-500/20 px-4 py-1 text-xl text-amber-200 pixelated">
          Tailwind + React + @game/shared OK
        </div>
      </div>
    </main>
  );
}
