"use client";

import { useState, useRef, useEffect } from "react";
import 'katex/dist/katex.min.css';
import { InlineMath, BlockMath } from 'react-katex';

interface Option {
  id: number;
  textValue: string | null;
  imageUrl: string | null;
  isCorrect: boolean;
}

interface ReadingText {
  id: number;
  text: string;
}

interface Question {
  id: number;
  questionText: string | null;
  imageUrl: string | null;
  questionType: string;
  points: number;
  options: Option[];
  readingText: ReadingText | null;
}

export default function Home() {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedSubject, setSelectedSubject] = useState<string>("");
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const subjects = [
    "Математика 1",
    "Математика 2",
    "Окшоштуктар жана сүйлөмдөрдү толуктоо",
    "Окуп жана түшүнүү",
    "Кыргыз тилинин практикалык грамматикасы"
  ];

  // Загрузка вопросов из API
  const loadQuestions = async (subject: string) => {
    setLoading(true);
    try {
      const response = await fetch(`/api/questions?type=${encodeURIComponent(subject)}`);
      
      if (!response.ok) {
        const errorData = await response.json();
        console.error('API Error:', errorData);
        throw new Error(errorData.details || errorData.error || 'Failed to fetch questions');
      }
      
      const data = await response.json();
      console.log('Loaded questions:', data);
      setQuestions(data);
    } catch (error) {
      console.error('Error loading questions:', error);
      alert(`Ката: ${error instanceof Error ? error.message : 'Суроолорду жүктөөдө ката'}`);
      setQuestions([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubjectClick = async (subject: string) => {
    setSelectedSubject(subject);
    setIsDropdownOpen(false);
    setIsModalOpen(true);
    await loadQuestions(subject);
  };

  // Рендеринг текста с LaTeX
  const renderLatexText = (text: string) => {
    return text.split(/(\$\$[\s\S]+?\$\$|\$[^$]+?\$)/g).map((part, index) => {
      if (part.startsWith('$$') && part.endsWith('$$')) {
        // Block math
        return <BlockMath key={index} math={part.slice(2, -2)} />;
      } else if (part.startsWith('$') && part.endsWith('$')) {
        // Inline math
        return <InlineMath key={index} math={part.slice(1, -1)} />;
      } else {
        // Regular text
        return <span key={index}>{part}</span>;
      }
    });
  };

  // Закрыть dropdown при клике вне его
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Блокировать скролл когда модальное окно открыто
  useEffect(() => {
    if (isModalOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isModalOpen]);
  const aiModels = [
    { name: "ChatGPT", position: "left-[29%] bottom-12", rotate: "rotate-[350deg]", url: "https://chat.openai.com" },
    { name: "Gemini", position: "left-[44%] bottom-21", rotate: "rotate-[356deg]", url: "https://gemini.google.com" },
    { name: "Claude", position: "left-[58%] bottom-21", rotate: "rotate-[4deg]", url: "https://claude.ai" },
    { name: "Deepseek", position: "left-[72%] bottom-12", rotate: "rotate-[12deg]", url: "https://www.deepseek.com" }
  ];

  return (
    <div className="relative flex flex-col min-h-screen">
      {/* Кнопка "Суроолор" в правом верхнем углу */}
      <div ref={dropdownRef} className="fixed top-4 right-4 z-20">
        <button
          onClick={() => setIsDropdownOpen(!isDropdownOpen)}
          className="group relative flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-amber-600 to-orange-700 hover:from-amber-700 hover:to-orange-800 text-white font-semibold rounded-lg shadow-lg hover:shadow-xl transition-all duration-200 text-sm"
        >
          {/* Иконка книги */}
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="h-4 w-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"
            />
          </svg>
          <span>Суроолор</span>
          {/* Стрелка */}
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className={`h-4 w-4 transition-transform duration-200 ${isDropdownOpen ? 'rotate-180' : ''}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>

        {/* Выпадающий список */}
        {isDropdownOpen && (
          <div className="absolute top-full right-0 mt-2 w-72 bg-white/80 backdrop-blur-md rounded-xl shadow-2xl overflow-hidden border border-white/40">
            {subjects.map((subject, index) => (
              <button
                key={index}
                onClick={() => {
                  handleSubjectClick(subject);
                }}
                className="group w-full text-left px-4 py-3 hover:bg-white/60 text-gray-900 hover:text-amber-700 font-medium transition-all duration-200 backdrop-blur-sm flex items-center gap-3 text-sm border-b border-white/30 last:border-b-0"
              >
                {/* Точка-индикатор */}
                <span className="w-2 h-2 rounded-full bg-amber-500 group-hover:bg-amber-700 transition-colors"></span>
                <span className="flex-1">{subject}</span>
                {/* Стрелка */}
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-4 w-4 opacity-0 group-hover:opacity-100 transition-opacity text-amber-600"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Модальное окно с вопросами */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="relative w-full max-w-4xl max-h-[90vh] bg-white rounded-2xl shadow-2xl overflow-hidden">
            {/* Заголовок модального окна */}
            <div className="sticky top-0 bg-gradient-to-r from-amber-600 to-orange-700 px-6 py-4 flex items-center justify-between z-10">
              <div className="flex items-center gap-3">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-6 w-6 text-white"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"
                  />
                </svg>
                <h2 className="text-xl font-bold text-white">{selectedSubject}</h2>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-2 hover:bg-white/20 rounded-lg transition-colors"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-6 w-6 text-white"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Список вопросов */}
            <div className="overflow-y-auto max-h-[calc(90vh-80px)] p-6">
              {loading ? (
                <div className="flex items-center justify-center py-20">
                  <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-amber-600"></div>
                </div>
              ) : questions.length === 0 ? (
                <div className="text-center py-20 text-gray-500">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-16 w-16 mx-auto mb-4 text-gray-400"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M12 12h.01M12 12h.01M12 12h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                  <p className="text-lg font-medium">Суроолор табылган жок</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {questions.map((question, index) => (
                    <div
                      key={question.id}
                      className="group bg-gradient-to-r from-amber-50 to-orange-50 hover:from-amber-100 hover:to-orange-100 rounded-xl p-5 border border-amber-200 hover:border-amber-300 transition-all duration-200 hover:shadow-lg"
                    >
                      <div className="flex items-start gap-4">
                        {/* Номер вопроса */}
                        <div className="flex-shrink-0 w-10 h-10 rounded-full bg-gradient-to-r from-amber-600 to-orange-700 text-white font-bold flex items-center justify-center text-lg">
                          {index + 1}
                        </div>
                        
                        {/* Текст вопроса */}
                        <div className="flex-1">
                          {/* Текст для чтения (если есть) */}
                          {question.readingText && (
                            <div className="mb-4 p-4 bg-white/60 rounded-lg border border-amber-200">
                              <p className="text-sm font-semibold text-amber-800 mb-2">Текст для чтения:</p>
                              <div className="text-gray-700 text-base leading-relaxed">
                                {renderLatexText(question.readingText.text)}
                              </div>
                            </div>
                          )}

                          {/* Текст вопроса */}
                          {question.questionText && (
                            <div className="text-gray-800 text-lg leading-relaxed mb-3">
                              {renderLatexText(question.questionText)}
                            </div>
                          )}

                          {/* Картинка вопроса */}
                          {question.imageUrl && (
                            <div className="mb-3">
                              <img
                                src={question.imageUrl}
                                alt={`Question ${index + 1}`}
                                className="max-w-full h-auto rounded-lg"
                              />
                            </div>
                          )}

                          {/* Варианты ответов */}
                          {question.options.length > 0 && (
                            <div className="mt-4 space-y-2">
                              {question.options.map((option, optIndex) => (
                                <div
                                  key={option.id}
                                  className="flex items-start gap-3 p-3 bg-white/40 rounded-lg hover:bg-white/60 transition-colors"
                                >
                                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-amber-200 text-amber-800 font-semibold text-sm flex items-center justify-center">
                                    {String.fromCharCode(65 + optIndex)}
                                  </span>
                                  <div className="flex-1">
                                    {option.textValue && (
                                      <div className="text-gray-700">
                                        {renderLatexText(option.textValue)}
                                      </div>
                                    )}
                                    {option.imageUrl && (
                                      <img
                                        src={option.imageUrl}
                                        alt={`Option ${String.fromCharCode(65 + optIndex)}`}
                                        className="max-w-xs h-auto rounded"
                                      />
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Баллы */}
                          <div className="mt-3 text-sm text-amber-700 font-medium">
                            Баллы: {question.points}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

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
