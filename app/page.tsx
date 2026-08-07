import Image from "next/image";

export default function Home() {
  const aiModels = [
    { name: "ChatGPT", position: "left-[29%] bottom-12", rotate: "rotate-[350deg]", url: "https://chat.openai.com" },
    { name: "Gemini", position: "left-[44%] bottom-21", rotate: "rotate-[356deg]", url: "https://gemini.google.com" },
    { name: "Claude", position: "left-[58%] bottom-21", rotate: "rotate-[4deg]", url: "https://claude.ai" },
    { name: "Deepseek", position: "left-[72%] bottom-12", rotate: "rotate-[12deg]", url: "https://www.deepseek.com" }
  ];

  return (
    <div className="relative flex flex-col min-h-screen">
      {/* Кнопки AI моделей - только на десктопе */}
      <div className="hidden md:block fixed inset-0 z-10 pointer-events-none">
        {aiModels.map((model) => (
          <a
            key={model.name}
            href={model.url}
            target="_blank"
            rel="noopener noreferrer"
            className={`absolute ${model.position} transform -translate-x-1/2 ${model.rotate} pointer-events-auto`}
          >
            <button className="px-10 py-2 bg-white/90 hover:bg-[#2a1102] text-gray-900 hover:text-white font-bold rounded-lg shadow-lg hover:shadow-xl transition-all duration-300 backdrop-blur-sm">
              {model.name}
            </button>
          </a>
        ))}
      </div>

      <main className="flex flex-1 w-full max-w-3xl flex-col items-center justify-between py-32 px-16 sm:items-start mx-auto">
        {/* Ваш контент здесь */}
      </main>
    </div>
  );
}
