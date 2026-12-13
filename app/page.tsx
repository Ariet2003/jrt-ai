"use client";

import { useState, useRef, useEffect } from "react";
import { InlineMath, BlockMath } from 'react-katex';
import TestRunner from "./components/TestRunner";
import { ANTHROPIC_ONLY_LINEUP, DEFAULT_AI_MODE } from "@/lib/ai/lineup";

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

interface Settings {
  ai_mode: string;
  openai_api_key: string;
  openai_model: string;
  openai_name: string;
  anthropic_api_key: string;
  anthropic_model: string;
  anthropic_name: string;
  google_api_key: string;
  google_model: string;
  google_name: string;
  deepseek_api_key: string;
  deepseek_model: string;
  deepseek_name: string;
}

export default function Home() {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [selectedSubject, setSelectedSubject] = useState<string>("");
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(false);
  const [settingsLoading, setSettingsLoading] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  
  const [settings, setSettings] = useState<Settings>({
    ai_mode: DEFAULT_AI_MODE,
    openai_api_key: '',
    openai_model: 'gpt-6.3-astra',
    openai_name: 'ChatGPT',
    anthropic_api_key: '',
    anthropic_model: 'claude-fable-5-2',
    anthropic_name: 'Claude',
    google_api_key: '',
    google_model: 'gemini-4-argon',
    google_name: 'Gemini',
    deepseek_api_key: '',
    deepseek_model: 'deepseek-v4-pro',
    deepseek_name: 'DeepSeek',
  });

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

  // Сохранение настроек
  const saveSettings = async () => {
    setSettingsLoading(true);
    try {
      const response = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      
      if (response.ok) {
        window.dispatchEvent(new Event('jrt-settings-saved'));
        alert('Тууралоолор ийгиликтүү сакталды!');
        setIsSettingsOpen(false);
      } else {
        alert('Тууралоолорду сактоодо ката кетти');
      }
    } catch (error) {
      console.error('Error saving settings:', error);
      alert('Тууралоолорду сактоодо ката кетти');
    } finally {
      setSettingsLoading(false);
    }
  };

  // Загрузка настроек при монтировании компонента
  useEffect(() => {
    let alive = true;
    fetch('/api/settings')
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (alive && data) setSettings((prevSettings) => ({ ...prevSettings, ...data }));
      })
      .catch((error) => console.error('Error loading settings:', error));
    return () => {
      alive = false;
    };
  }, []);

  // Рендеринг текста с обработкой *жирного текста* и ____ как линии
  const renderReadingText = (text: string) => {
    // Сначала разделяем по линиям (4 или более подчеркиваний)
    const lines = text.split('\n');
    
    return lines.map((line, lineIndex) => {
      // Проверяем, является ли строка линией (только подчеркивания)
      if (/^_{4,}$/.test(line.trim())) {
        return (
          <div key={lineIndex}>
            <hr className="border-t-2 border-gray-400 my-2" />
          </div>
        );
      }
      
      // Обрабатываем *жирный текст* и заменяем ____ внутри строки на линию
      const parts = line.split(/(\*[^*]+\*|_{4,})/g);
      
      const processedParts = parts.map((part, index) => {
        if (part.startsWith('*') && part.endsWith('*')) {
          // Убираем звездочки и делаем текст жирным
          const boldText = part.slice(1, -1);
          return <strong key={`${lineIndex}-${index}`}>{boldText}</strong>;
        } else if (/^_{4,}$/.test(part)) {
          // Заменяем подчеркивания на линию
          return <span key={`${lineIndex}-${index}`} className="inline-block border-b-2 border-gray-400 w-32 mx-1 align-middle"></span>;
        }
        return <span key={`${lineIndex}-${index}`}>{part}</span>;
      });
      
      return (
        <div key={lineIndex}>
          {processedParts}
          {lineIndex < lines.length - 1 && '\n'}
        </div>
      );
    });
  };

  // Рендеринг текста с обработкой *курсива* для грамматики
  const renderGrammarText = (text: string) => {
    if (!text) return null;
    
    // Разбиваем текст по *текст*
    const parts = text.split(/(\*[^*]+\*)/g);
    
    return parts.map((part, index) => {
      if (part.startsWith('*') && part.endsWith('*')) {
        // Убираем звездочки и делаем текст курсивным
        const italicText = part.slice(1, -1);
        return <em key={index}>{italicText}</em>;
      }
      return <span key={index}>{part}</span>;
    });
  };

  // Рендеринг текста с LaTeX
  const renderLatexText = (text: string) => {
    if (!text) return null;
    
    // Проверяем, есть ли уже обрамляющие $
    const hasDelimiters = /\$\$[\s\S]+?\$\$|\$[^$]+?\$/.test(text);
    
    if (hasDelimiters) {
      // Стандартная обработка с $ и $$
      const parts = text.split(/(\$\$[\s\S]+?\$\$|\$[^$]+?\$)/g);
      
      return parts.map((part, index) => {
        if (!part) return null;
        
        if (part.startsWith('$$') && part.endsWith('$$')) {
          const math = part.slice(2, -2);
          try {
            return <BlockMath key={index} math={math} />;
          } catch (error) {
            console.error('Error rendering block math:', math, error);
            return <span key={index} className="text-red-500">{part}</span>;
          }
        } else if (part.startsWith('$') && part.endsWith('$')) {
          let math = part.slice(1, -1);
          // Добавляем \displaystyle к формулам с дробями для нормального отображения
          if (math.includes('\\frac') && !math.includes('\\displaystyle')) {
            math = '\\displaystyle ' + math;
          }
          try {
            return <InlineMath key={index} math={math} />;
          } catch (error) {
            console.error('Error rendering inline math:', math, error);
            return <span key={index} className="text-red-500">{part}</span>;
          }
        } else {
          return <span key={index}>{part}</span>;
        }
      }).filter(Boolean);
    }
    
    // Проверяем наличие LaTeX команд или математических символов
    const hasLatexCommands = /\\[a-zA-Z]+|[a-zA-Z][_^]\{/.test(text);
    
    if (!hasLatexCommands) {
      // Обычный текст без LaTeX
      return <span>{text}</span>;
    }
    
    // Функция для нахождения соответствующей закрывающей скобки
    const findMatchingBrace = (str: string, startPos: number): number => {
      let depth = 1;
      let pos = startPos + 1;
      
      while (pos < str.length && depth > 0) {
        if (str[pos] === '{' && str[pos - 1] !== '\\') {
          depth++;
        } else if (str[pos] === '}' && str[pos - 1] !== '\\') {
          depth--;
        }
        pos++;
      }
      
      return depth === 0 ? pos - 1 : -1;
    };
    
    // Функция для поиска \right, соответствующего \left
    const findMatchingRight = (str: string, leftPos: number): number => {
      let depth = 1;
      let pos = leftPos;
      
      while (pos < str.length && depth > 0) {
        if (str.slice(pos, pos + 5) === '\\left') {
          depth++;
          pos += 5;
        } else if (str.slice(pos, pos + 6) === '\\right') {
          depth--;
          if (depth === 0) {
            pos += 6;
            if (pos < str.length) pos++; // Скобка после \right
            return pos;
          }
          pos += 6;
        } else {
          pos++;
        }
      }
      
      return -1;
    };
    
    // Парсим LaTeX выражения
    const parts: Array<{ type: 'text' | 'latex', content: string }> = [];
    let currentIndex = 0;
    
    for (let i = 0; i < text.length; i++) {
      // Специальная обработка для \left
      if (text.slice(i, i + 5) === '\\left') {
        if (i > currentIndex) {
          parts.push({ type: 'text', content: text.slice(currentIndex, i) });
        }
        
        const rightEnd = findMatchingRight(text, i + 5);
        
        if (rightEnd !== -1) {
          let latexEnd = rightEnd;
          
          // Проверяем ^ или _ после \right
          while (latexEnd < text.length && (text[latexEnd] === '^' || text[latexEnd] === '_')) {
            latexEnd++;
            if (latexEnd < text.length && text[latexEnd] === '{') {
              const closingBrace = findMatchingBrace(text, latexEnd);
              if (closingBrace === -1) break;
              latexEnd = closingBrace + 1;
            } else if (latexEnd < text.length && /[a-zA-Z0-9]/.test(text[latexEnd])) {
              latexEnd++;
            }
          }
          
          let latexContent = text.slice(i, latexEnd);
          // Добавляем \displaystyle к формулам с дробями внутри \left...\right
          if (latexContent.includes('\\frac') && !latexContent.includes('\\displaystyle')) {
            latexContent = '\\displaystyle ' + latexContent;
          }
          parts.push({ type: 'latex', content: latexContent });
          i = latexEnd - 1;
          currentIndex = latexEnd;
          continue;
        }
      }
      
      // Обработка символов с индексами/степенями: a_{18}, x^2, a19 (автоматически), etc.
      if (i < text.length - 1 && /[a-zA-Z]/.test(text[i])) {
        // Проверяем, что после буквы идет _ или ^ или цифры
        if (text[i + 1] === '_' || text[i + 1] === '^' || /[0-9]/.test(text[i + 1])) {
          if (i > currentIndex) {
            parts.push({ type: 'text', content: text.slice(currentIndex, i) });
          }
          
          const latexStart = i;
          let latexEnd = i + 1;
          
          // Случай 1: Явные _ или ^
          if (text[i + 1] === '_' || text[i + 1] === '^') {
            // Обрабатываем все индексы и степени
            while (latexEnd < text.length && (text[latexEnd] === '_' || text[latexEnd] === '^')) {
              latexEnd++; // Пропускаем _ или ^
              
              if (latexEnd < text.length && text[latexEnd] === '{') {
                const closingBrace = findMatchingBrace(text, latexEnd);
                if (closingBrace !== -1) {
                  latexEnd = closingBrace + 1;
                } else {
                  break;
                }
              } else if (latexEnd < text.length && /[a-zA-Z0-9]/.test(text[latexEnd])) {
                latexEnd++;
              } else {
                break;
              }
            }
          }
          // Случай 2: Цифры сразу после буквы (a19 -> a_{19})
          else if (/[0-9]/.test(text[i + 1])) {
            // Собираем все последующие цифры
            while (latexEnd < text.length && /[0-9]/.test(text[latexEnd])) {
              latexEnd++;
            }
            
            // Преобразуем a19 в a_{19}
            const letter = text[i];
            const numbers = text.slice(i + 1, latexEnd);
            const latexContent = `${letter}_{${numbers}}`;
            
            console.log('Auto-converted to subscript:', text.slice(latexStart, latexEnd), '->', latexContent);
            parts.push({ type: 'latex', content: latexContent });
            i = latexEnd - 1;
            currentIndex = latexEnd;
            continue;
          }
          
          const latexContent = text.slice(latexStart, latexEnd);
          console.log('Parsed subscript/superscript:', latexContent);
          parts.push({ type: 'latex', content: latexContent });
          i = latexEnd - 1;
          currentIndex = latexEnd;
          continue;
        }
      }
      
      // Обработка LaTeX команд, начинающихся с \
      if (text[i] === '\\' && i + 1 < text.length && /[a-zA-Z]/.test(text[i + 1])) {
        if (i > currentIndex) {
          parts.push({ type: 'text', content: text.slice(currentIndex, i) });
        }
        
        let cmdEnd = i + 1;
        while (cmdEnd < text.length && /[a-zA-Z]/.test(text[cmdEnd])) {
          cmdEnd++;
        }
        
        let latexEnd = cmdEnd;
        
        // Ищем аргументы в фигурных скобках
        while (latexEnd < text.length && text[latexEnd] === '{') {
          const closingBrace = findMatchingBrace(text, latexEnd);
          if (closingBrace === -1) break;
          latexEnd = closingBrace + 1;
        }
        
        // Если после команды идет ^ или _
        while (latexEnd < text.length && (text[latexEnd] === '^' || text[latexEnd] === '_')) {
          latexEnd++;
          if (latexEnd < text.length && text[latexEnd] === '{') {
            const closingBrace = findMatchingBrace(text, latexEnd);
            if (closingBrace === -1) break;
            latexEnd = closingBrace + 1;
          } else if (latexEnd < text.length && /[a-zA-Z0-9]/.test(text[latexEnd])) {
            latexEnd++;
          }
        }
        
        let latexContent = text.slice(i, latexEnd);
        // Добавляем \displaystyle к дробям для нормального отображения
        if (latexContent.includes('\\frac') && !latexContent.includes('\\displaystyle')) {
          latexContent = '\\displaystyle ' + latexContent;
        }
        parts.push({ type: 'latex', content: latexContent });
        i = latexEnd - 1;
        currentIndex = latexEnd;
      }
    }
    
    // Добавляем оставшийся текст
    if (currentIndex < text.length) {
      parts.push({ type: 'text', content: text.slice(currentIndex) });
    }
    
    // Если не нашли LaTeX части, рендерим весь текст как есть
    if (parts.length === 0 || parts.every(p => p.type === 'text')) {
      return <span>{text}</span>;
    }
    
    // Рендерим все части
    return (
      <>
        {parts.map((part, index) => {
          if (part.type === 'latex') {
            try {
              return <InlineMath key={index} math={part.content} />;
            } catch (error) {
              console.error('Error rendering LaTeX:', part.content, error);
              return <span key={index} className="text-red-500">{part.content}</span>;
            }
          } else {
            return <span key={index}>{part.content}</span>;
          }
        })}
      </>
    );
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
    if (isModalOpen || isSettingsOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isModalOpen, isSettingsOpen]);
  return (
    <div className="relative flex flex-col min-h-screen">
      {/* Тестирование нейросетей: кнопка старта / таймер / прогресс 4 ИИ */}
      <TestRunner />

      {/* Кнопки "Суроолор" и "Настройки" в правом верхнем углу */}
      <div ref={dropdownRef} className="fixed top-3 right-3 sm:top-4 sm:right-4 z-40 flex items-center gap-2">
        {/* Кнопка настроек */}
        <button
          onClick={() => setIsSettingsOpen(true)}
          className="p-2.5 rounded-xl border border-white/10 bg-[#14100d]/75 backdrop-blur-xl text-white shadow-2xl hover:bg-[#1d1713]/85 transition"
          title="Жөндөөлөр"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="h-5 w-5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
            />
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
            />
          </svg>
        </button>

        {/* Кнопка "Суроолор" */}
        <button
          onClick={() => setIsDropdownOpen(!isDropdownOpen)}
          className="group relative flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium border border-white/10 bg-[#14100d]/75 backdrop-blur-xl text-white shadow-2xl hover:bg-[#1d1713]/85 transition"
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
          <div className="absolute top-full right-0 mt-2 w-72 bg-[#14100d]/90 backdrop-blur-xl rounded-xl shadow-2xl overflow-hidden border border-white/10">
            {subjects.map((subject, index) => (
              <button
                key={index}
                onClick={() => {
                  handleSubjectClick(subject);
                }}
                className="group w-full text-left px-4 py-3 hover:bg-white/10 text-white/85 hover:text-amber-300 font-medium transition-all duration-200 flex items-center gap-3 text-sm border-b border-white/5 last:border-b-0"
              >
                {/* Точка-индикатор */}
                <span className="w-2 h-2 rounded-full bg-amber-400/70 group-hover:bg-amber-300 transition-colors"></span>
                <span className="flex-1">{subject}</span>
                {/* Стрелка */}
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-4 w-4 opacity-0 group-hover:opacity-100 transition-opacity text-amber-300"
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
          <div className="relative w-full max-w-5xl max-h-[90vh] bg-white rounded-2xl shadow-2xl overflow-hidden">
            {/* Заголовок модального окна */}
            <div className="sticky top-0 bg-white px-6 py-4 z-10 border-b-2 border-gray-300">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-6 w-6 text-gray-800"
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
                  <h2 className="text-xl font-bold text-gray-900">{selectedSubject}</h2>
                </div>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-6 w-6 text-gray-700"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
              
              {/* Заголовки колонок - только для Математика 1 */}
              {selectedSubject === "Математика 1" && (
                <div className="grid grid-cols-2 gap-6">
                  <div className="text-center">
                    <h3 className="text-xl font-bold text-gray-900 underline decoration-2 underline-offset-4">
                      А ТИЛКЕСИ
                    </h3>
                  </div>
                  <div className="text-center">
                    <h3 className="text-xl font-bold text-gray-900 underline decoration-2 underline-offset-4">
                      Б ТИЛКЕСИ
                    </h3>
                  </div>
                </div>
              )}
            </div>

            {/* Список вопросов */}
            <div className="overflow-y-auto max-h-[calc(90vh-160px)] p-6 bg-gray-50">
              {loading ? (
                <div className="flex items-center justify-center py-20">
                  <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-gray-800"></div>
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
              ) : selectedSubject === "Окуп жана түшүнүү" ? (
                // Специальная логика для "Окуп жана түшүнүү" - группируем по readingText
                <div className="space-y-8">
                  {(() => {
                    // Группируем вопросы по readingText ID
                    const grouped: { [key: string]: Question[] } = {};
                    const noTextQuestions: Question[] = [];
                    
                    questions.forEach((q) => {
                      if (q.readingText) {
                        const textId = q.readingText.id.toString();
                        if (!grouped[textId]) {
                          grouped[textId] = [];
                        }
                        grouped[textId].push(q);
                      } else {
                        noTextQuestions.push(q);
                      }
                    });

                    return (
                      <>
                        {/* Отображаем группы вопросов с одинаковым текстом */}
                        {Object.entries(grouped).map(([textId, questionsGroup], groupIndex) => (
                          <div key={textId} className="bg-white rounded-lg p-8 space-y-8">
                            {/* Заголовок группы текстов */}
                            <div className="text-center mb-4">
                              <h3 className="text-xl font-bold text-gray-900 border-b-2 border-gray-300 pb-2">
                                Текст {groupIndex + 1}
                              </h3>
                            </div>

                            {/* Текст для чтения - показываем только один раз */}
                            <div className="mb-6 p-5 bg-gray-50 rounded-lg border border-gray-300">
                              <div className="text-gray-800 text-sm leading-relaxed whitespace-pre-wrap font-mono columns-2 gap-6">
                                {renderReadingText(questionsGroup[0].readingText!.text)}
                              </div>
                            </div>

                            {/* Все вопросы для этого текста */}
                            {questionsGroup.map((question, groupIndex) => {
                              const questionNumber = questions.indexOf(question) + 1;
                              return (
                                <div key={question.id}>
                                  {groupIndex > 0 && <div className="border-t-2 border-gray-300 mb-8 mt-8"></div>}
                                  
                                  {/* Картинка вопроса */}
                                  {question.imageUrl && (
                                    <div className="mb-6 flex justify-center">
                                      <img
                                        src={question.imageUrl}
                                        alt={`Question ${questionNumber}`}
                                        className="max-w-full h-auto rounded-lg"
                                      />
                                    </div>
                                  )}

                                  {/* Вопрос в одну строку с номером */}
                                  <div className="flex items-start gap-4 mb-4">
                                    <div className="flex-shrink-0 text-2xl font-bold text-gray-900">
                                      {questionNumber}.
                                    </div>
                                    <div className="flex-1">
                                      {/* Текст вопроса */}
                                      {question.questionText && (
                                        <div className="text-gray-800 text-lg mb-4">
                                          {renderLatexText(question.questionText)}
                                        </div>
                                      )}

                                      {/* Варианты ответов - вертикальный список */}
                                      {question.options.length > 0 && (
                                        <div className="space-y-2">
                                          {question.options
                                            .sort((a, b) => a.id - b.id)
                                            .map((option, optIndex) => (
                                              <div key={option.id} className="flex items-start gap-2">
                                                <span className="text-gray-900 font-medium text-lg">
                                                  ({['А', 'Б', 'В', 'Г', 'Д'][optIndex]})
                                                </span>
                                                <div className="flex-1">
                                                  {option.textValue && (
                                                    <div className="text-gray-900 text-lg">
                                                      {renderLatexText(option.textValue)}
                                                    </div>
                                                  )}
                                                  {option.imageUrl && (
                                                    <img
                                                      src={option.imageUrl}
                                                      alt={`Option ${['А', 'Б', 'В', 'Г', 'Д'][optIndex]}`}
                                                      className="max-w-full h-auto"
                                                    />
                                                  )}
                                                </div>
                                              </div>
                                            ))}
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  {/* Баллы и правильный ответ */}
                                  <div className="mt-3 flex items-center justify-between text-sm">
                                    <div className="text-gray-600 font-medium">
                                      Баллы: {question.points}
                                    </div>
                                    <div className="text-green-700 font-semibold">
                                      Правильный ответ: {question.options
                                        .sort((a, b) => a.id - b.id)
                                        .map((option, idx) => option.isCorrect ? ['А', 'Б', 'В', 'Г', 'Д'][idx] : null)
                                        .filter(Boolean)
                                        .join(', ') || 'Не указан'}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ))}

                        {/* Вопросы без текста для чтения */}
                        {noTextQuestions.map((question) => {
                          const questionNumber = questions.indexOf(question) + 1;
                          return (
                            <div key={question.id} className="bg-white rounded-lg p-8">
                              {question.imageUrl && (
                                <div className="mb-6 flex justify-center">
                                  <img
                                    src={question.imageUrl}
                                    alt={`Question ${questionNumber}`}
                                    className="max-w-full h-auto rounded-lg"
                                  />
                                </div>
                              )}

                              {question.questionText && (
                                <div className="mb-6 text-gray-800 text-lg leading-relaxed text-center">
                                  {renderLatexText(question.questionText)}
                                </div>
                              )}

                              <div className="flex items-start gap-6">
                                <div className="flex-shrink-0 text-2xl font-bold text-gray-900 pt-2">
                                  {questionNumber}.
                                </div>

                                {question.options.length > 0 && (
                                  <div className="flex-1 grid grid-cols-2 gap-6">
                                    {question.options
                                      .sort((a, b) => a.id - b.id)
                                      .slice(0, 2)
                                      .map((option, optIndex) => (
                                        <div
                                          key={option.id}
                                          className="border-2 border-gray-900 rounded p-4 min-h-[100px] flex items-center justify-center text-center"
                                        >
                                          {option.textValue && (
                                            <div className="text-gray-900 text-lg">
                                              {renderLatexText(option.textValue)}
                                            </div>
                                          )}
                                          {option.imageUrl && (
                                            <img
                                              src={option.imageUrl}
                                              alt={`Option ${String.fromCharCode(65 + optIndex)}`}
                                              className="max-w-full h-auto"
                                            />
                                          )}
                                        </div>
                                      ))}
                                  </div>
                                )}
                              </div>

                              <div className="mt-6 border-t-2 border-gray-900"></div>

                              <div className="mt-3 flex items-center justify-between">
                                <div className="text-sm text-gray-600 font-medium">
                                  Баллы: {question.points}
                                </div>
                                <div className="text-sm text-green-700 font-semibold">
                                  Правильный ответ: {question.options
                                    .sort((a, b) => a.id - b.id)
                                    .map((option, idx) => option.isCorrect ? ['А', 'Б', 'В', 'Г', 'Д'][idx] : null)
                                    .filter(Boolean)
                                    .join(', ') || 'Не указан'}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </>
                    );
                  })()}
                </div>
              ) : (
                // Обычная логика для остальных предметов
                <div className="space-y-8">
                  {questions.map((question, index) => {
                    // Для Математика 2 нумерация начинается с 31
                    const questionNumber = selectedSubject === "Математика 2" ? index + 31 : index + 1;
                    
                    return (
                    <div
                      key={question.id}
                      className="bg-white rounded-lg p-8"
                    >
                      {/* Текст для чтения (если есть) */}
                      {question.readingText && (
                        <div className="mb-6 p-5 bg-gray-50 rounded-lg border border-gray-300">
                          <div className="text-gray-800 text-sm leading-relaxed whitespace-pre-wrap font-mono columns-2 gap-6">
                            {renderReadingText(question.readingText.text)}
                          </div>
                        </div>
                      )}

                      {/* Картинка вопроса - показываем сверху перед текстом */}
                      {question.imageUrl && (
                        <div className="mb-6 flex justify-center">
                          <img
                            src={question.imageUrl}
                            alt={`Question ${questionNumber}`}
                            className="max-w-full h-auto rounded-lg"
                          />
                        </div>
                      )}

                      {/* Для Математика 2, Аналогий и Грамматики - номер вопроса перед текстом */}
                      {(selectedSubject === "Математика 2" || selectedSubject === "Окшоштуктар жана сүйлөмдөрдү толуктоо" || selectedSubject === "Кыргыз тилинин практикалык грамматикасы") && (
                        <div className="mb-4">
                          <span className="text-2xl font-bold text-gray-900 mr-4">
                            {questionNumber}.
                          </span>
                          {question.questionText && (
                            <span className={`text-gray-800 text-lg leading-relaxed whitespace-pre-line ${(selectedSubject === "Окшоштуктар жана сүйлөмдөрдү толуктоо" || selectedSubject === "Кыргыз тилинин практикалык грамматикасы") ? "font-bold" : ""}`}>
                              {selectedSubject === "Кыргыз тилинин практикалык грамматикасы" 
                                ? renderGrammarText(question.questionText)
                                : renderLatexText(question.questionText)
                              }
                            </span>
                          )}
                        </div>
                      )}

                      {/* Для остальных - текст вопроса по центру */}
                      {selectedSubject !== "Математика 2" && selectedSubject !== "Окшоштуктар жана сүйлөмдөрдү толуктоо" && selectedSubject !== "Кыргыз тилинин практикалык грамматикасы" && question.questionText && (
                        <div className="mb-6 text-gray-800 text-lg leading-relaxed text-center">
                          {renderLatexText(question.questionText)}
                        </div>
                      )}

                      {/* Номер вопроса и варианты */}
                      <div className="flex items-start gap-6">
                        {/* Номер вопроса - только для не-Математика 2, не-Аналогий и не-Грамматики */}
                        {selectedSubject !== "Математика 2" && selectedSubject !== "Окшоштуктар жана сүйлөмдөрдү толуктоо" && selectedSubject !== "Кыргыз тилинин практикалык грамматикасы" && (
                          <div className="flex-shrink-0 text-2xl font-bold text-gray-900 pt-2">
                            {questionNumber}.
                          </div>
                        )}

                        {/* Варианты ответов */}
                        {question.options.length > 0 && (
                          <>
                            {/* Для Математика 1 - две колонки с рамками (только первые 2 варианта) */}
                            {selectedSubject === "Математика 1" && (
                              <div className="flex-1 grid grid-cols-2 gap-6">
                                {question.options
                                  .sort((a, b) => a.id - b.id)
                                  .slice(0, 2)
                                  .map((option, optIndex) => (
                                    <div
                                      key={option.id}
                                      className="border-2 border-gray-900 rounded p-4 min-h-[100px] flex items-center justify-center text-center"
                                    >
                                      {option.textValue && (
                                        <div className="text-gray-900 text-lg">
                                          {renderLatexText(option.textValue)}
                                        </div>
                                      )}
                                      {option.imageUrl && (
                                        <img
                                          src={option.imageUrl}
                                          alt={`Option ${String.fromCharCode(65 + optIndex)}`}
                                          className="max-w-full h-auto"
                                        />
                                      )}
                                    </div>
                                  ))}
                              </div>
                            )}

                            {/* Для Математика 2 и Аналогий - вертикальный список с метками */}
                            {(selectedSubject === "Математика 2" || selectedSubject === "Окшоштуктар жана сүйлөмдөрдү толуктоо") && (
                              <div className="flex-1 space-y-3">
                                {question.options
                                  .sort((a, b) => a.id - b.id)
                                  .map((option, optIndex) => (
                                    <div key={option.id} className="flex items-start gap-3">
                                      <span className="text-gray-900 font-medium text-lg">
                                        ({['А', 'Б', 'В', 'Г', 'Д'][optIndex]})
                                      </span>
                                      <div className="flex-1">
                                        {option.textValue && (
                                          <div className="text-gray-900 text-lg">
                                            {renderLatexText(option.textValue)}
                                          </div>
                                        )}
                                        {option.imageUrl && (
                                          <img
                                            src={option.imageUrl}
                                            alt={`Option ${['А', 'Б', 'В', 'Г', 'Д'][optIndex]}`}
                                            className="max-w-full h-auto"
                                          />
                                        )}
                                      </div>
                                    </div>
                                  ))}
                              </div>
                            )}

                            {/* Для Грамматики - вертикальный список без меток (метки в БД) */}
                            {selectedSubject === "Кыргыз тилинин практикалык грамматикасы" && (
                              <div className="flex-1 space-y-3">
                                {question.options
                                  .sort((a, b) => a.id - b.id)
                                  .map((option) => (
                                    <div key={option.id} className="flex items-start">
                                      <div className="flex-1">
                                        {option.textValue && (
                                          <div className="text-gray-900 text-lg">
                                            {renderGrammarText(option.textValue)}
                                          </div>
                                        )}
                                        {option.imageUrl && (
                                          <img
                                            src={option.imageUrl}
                                            alt={`Option ${option.id}`}
                                            className="max-w-full h-auto"
                                          />
                                        )}
                                      </div>
                                    </div>
                                  ))}
                              </div>
                            )}

                            {/* Для остальных предметов - старый формат */}
                            {selectedSubject !== "Математика 1" && selectedSubject !== "Математика 2" && selectedSubject !== "Окшоштуктар жана сүйлөмдөрдү толуктоо" && selectedSubject !== "Кыргыз тилинин практикалык грамматикасы" && (
                              <div className="flex-1 grid grid-cols-2 gap-6">
                                {question.options
                                  .sort((a, b) => a.id - b.id)
                                  .slice(0, 2)
                                  .map((option, optIndex) => (
                                    <div
                                      key={option.id}
                                      className="border-2 border-gray-900 rounded p-4 min-h-[100px] flex items-center justify-center text-center"
                                    >
                                      {option.textValue && (
                                        <div className="text-gray-900 text-lg">
                                          {renderLatexText(option.textValue)}
                                        </div>
                                      )}
                                      {option.imageUrl && (
                                        <img
                                          src={option.imageUrl}
                                          alt={`Option ${String.fromCharCode(65 + optIndex)}`}
                                          className="max-w-full h-auto"
                                        />
                                      )}
                                    </div>
                                  ))}
                              </div>
                            )}
                          </>
                        )}
                      </div>

                      {/* Разделительная линия */}
                      <div className="mt-6 border-t-2 border-gray-900"></div>

                      {/* Баллы и правильный ответ */}
                      <div className="mt-3 flex items-center justify-between">
                        <div className="text-sm text-gray-600 font-medium">
                          Баллы: {question.points}
                        </div>
                        <div className="text-sm text-green-700 font-semibold">
                          Правильный ответ: {question.options
                            .sort((a, b) => a.id - b.id)
                            .map((option, idx) => option.isCorrect ? ['А', 'Б', 'В', 'Г', 'Д'][idx] : null)
                            .filter(Boolean)
                            .join(', ') || 'Не указан'}
                        </div>
                      </div>
                    </div>
                  );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Модальное окно настроек */}
      {isSettingsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="relative w-full max-w-3xl max-h-[90vh] bg-white/90 backdrop-blur-md rounded-2xl shadow-2xl overflow-hidden border border-white/40">
            {/* Заголовок */}
            <div className="sticky top-0 bg-white/80 backdrop-blur-md px-6 py-4 z-10 border-b-2 border-gray-300">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-6 w-6 text-gray-800"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                    />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                    />
                  </svg>
                  <h2 className="text-xl font-bold text-gray-900">Жасалма интеллект тууралоолору</h2>
                </div>
                <button
                  onClick={() => setIsSettingsOpen(false)}
                  className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-6 w-6 text-gray-700"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Форма настроек */}
            <div className="overflow-y-auto max-h-[calc(90vh-160px)] p-6 bg-gray-50/50 backdrop-blur-sm">
              <div className="space-y-4">
                {/* Режим: все через Claude API или каждая компания со своим ключом */}
                <div className="bg-white/80 backdrop-blur-md rounded-xl p-5 shadow-lg border border-white/40">
                  <h3 className="text-base font-bold text-gray-900 mb-3">Катышуучулар кайсы API аркылуу иштейт</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {[
                      { value: 'anthropic_only', title: 'Баары Claude API аркылуу', hint: 'Бир Anthropic ачкычы, 4 башка модель' },
                      { value: 'per_provider', title: 'Ар бир компания өзүнчө', hint: 'OpenAI, Anthropic, Google, DeepSeek ачкычтары' },
                    ].map((mode) => (
                      <button
                        key={mode.value}
                        type="button"
                        onClick={() => setSettings({ ...settings, ai_mode: mode.value })}
                        className={`text-left rounded-lg border px-3 py-2.5 transition-all ${
                          settings.ai_mode === mode.value
                            ? 'border-amber-500 bg-amber-50 ring-2 ring-amber-400/50'
                            : 'border-gray-300 bg-white/90 hover:border-amber-300'
                        }`}
                      >
                        <div className="text-sm font-semibold text-gray-900">{mode.title}</div>
                        <div className="text-xs text-gray-500">{mode.hint}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {settings.ai_mode !== 'per_provider' && (
                  <div className="bg-white/80 backdrop-blur-md rounded-xl p-5 shadow-lg border border-white/40">
                    <h3 className="text-base font-bold text-gray-900 mb-3 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-orange-500"></span>
                      Anthropic API ачкычы
                    </h3>
                    <input
                      type="password"
                      value={settings.anthropic_api_key}
                      onChange={(e) => setSettings({ ...settings, anthropic_api_key: e.target.value })}
                      className="w-full px-3 py-2 text-sm text-gray-900 bg-white/90 backdrop-blur-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-transparent transition-all placeholder:text-gray-400"
                      placeholder="sk-ant-..."
                    />
                    <div className="mt-3 text-xs font-semibold text-gray-700">Класстагы катышуучулар</div>
                    <ul className="mt-1.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {Object.values(ANTHROPIC_ONLY_LINEUP).map((seat) => (
                        <li key={seat.model} className="flex items-center justify-between rounded-lg bg-gray-100/80 px-3 py-1.5 text-sm">
                          <span className="font-semibold text-gray-900">{seat.name}</span>
                          <span className="font-mono text-[11px] text-gray-500">{seat.model}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {settings.ai_mode === 'per_provider' && (
                <>
                {/* OpenAI / ChatGPT */}
                <div className="bg-white/80 backdrop-blur-md rounded-xl p-5 shadow-lg border border-white/40">
                  <h3 className="text-base font-bold text-gray-900 mb-3 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                    OpenAI (ChatGPT)
                  </h3>
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                        Аталышы
                      </label>
                      <input
                        type="text"
                        value={settings.openai_name}
                        onChange={(e) => setSettings({ ...settings, openai_name: e.target.value })}
                        className="w-full px-3 py-2 text-sm text-gray-900 bg-white/90 backdrop-blur-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-transparent transition-all placeholder:text-gray-400"
                        placeholder="ChatGPT"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                        API ачкычы
                      </label>
                      <input
                        type="password"
                        value={settings.openai_api_key}
                        onChange={(e) => setSettings({ ...settings, openai_api_key: e.target.value })}
                        className="w-full px-3 py-2 text-sm text-gray-900 bg-white/90 backdrop-blur-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-transparent transition-all placeholder:text-gray-400"
                        placeholder="sk-..."
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                        Модели
                      </label>
                      <input
                        type="text"
                        value={settings.openai_model}
                        onChange={(e) => setSettings({ ...settings, openai_model: e.target.value })}
                        className="w-full px-3 py-2 text-sm text-gray-900 bg-white/90 backdrop-blur-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-transparent transition-all placeholder:text-gray-400"
                        placeholder="gpt-6.3-astra"
                      />
                    </div>
                  </div>
                </div>

                {/* Anthropic / Claude */}
                <div className="bg-white/80 backdrop-blur-md rounded-xl p-5 shadow-lg border border-white/40">
                  <h3 className="text-base font-bold text-gray-900 mb-3 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-purple-500"></span>
                    Anthropic (Claude)
                  </h3>
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                        Аталышы
                      </label>
                      <input
                        type="text"
                        value={settings.anthropic_name}
                        onChange={(e) => setSettings({ ...settings, anthropic_name: e.target.value })}
                        className="w-full px-3 py-2 text-sm text-gray-900 bg-white/90 backdrop-blur-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all placeholder:text-gray-400"
                        placeholder="Claude"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                        API ачкычы
                      </label>
                      <input
                        type="password"
                        value={settings.anthropic_api_key}
                        onChange={(e) => setSettings({ ...settings, anthropic_api_key: e.target.value })}
                        className="w-full px-3 py-2 text-sm text-gray-900 bg-white/90 backdrop-blur-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all placeholder:text-gray-400"
                        placeholder="sk-ant-..."
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                        Модели
                      </label>
                      <input
                        type="text"
                        value={settings.anthropic_model}
                        onChange={(e) => setSettings({ ...settings, anthropic_model: e.target.value })}
                        className="w-full px-3 py-2 text-sm text-gray-900 bg-white/90 backdrop-blur-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all placeholder:text-gray-400"
                        placeholder="claude-fable-5-2"
                      />
                    </div>
                  </div>
                </div>

                {/* Google / Gemini */}
                <div className="bg-white/80 backdrop-blur-md rounded-xl p-5 shadow-lg border border-white/40">
                  <h3 className="text-base font-bold text-gray-900 mb-3 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                    Google (Gemini)
                  </h3>
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                        Аталышы
                      </label>
                      <input
                        type="text"
                        value={settings.google_name}
                        onChange={(e) => setSettings({ ...settings, google_name: e.target.value })}
                        className="w-full px-3 py-2 text-sm text-gray-900 bg-white/90 backdrop-blur-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all placeholder:text-gray-400"
                        placeholder="Gemini"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                        API ачкычы
                      </label>
                      <input
                        type="password"
                        value={settings.google_api_key}
                        onChange={(e) => setSettings({ ...settings, google_api_key: e.target.value })}
                        className="w-full px-3 py-2 text-sm text-gray-900 bg-white/90 backdrop-blur-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all placeholder:text-gray-400"
                        placeholder="AIza..."
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                        Модели
                      </label>
                      <input
                        type="text"
                        value={settings.google_model}
                        onChange={(e) => setSettings({ ...settings, google_model: e.target.value })}
                        className="w-full px-3 py-2 text-sm text-gray-900 bg-white/90 backdrop-blur-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all placeholder:text-gray-400"
                        placeholder="gemini-4-argon"
                      />
                    </div>
                  </div>
                </div>

                {/* DeepSeek */}
                <div className="bg-white/80 backdrop-blur-md rounded-xl p-5 shadow-lg border border-white/40">
                  <h3 className="text-base font-bold text-gray-900 mb-3 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-orange-500"></span>
                    DeepSeek
                  </h3>
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                        Аталышы
                      </label>
                      <input
                        type="text"
                        value={settings.deepseek_name}
                        onChange={(e) => setSettings({ ...settings, deepseek_name: e.target.value })}
                        className="w-full px-3 py-2 text-sm text-gray-900 bg-white/90 backdrop-blur-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent transition-all placeholder:text-gray-400"
                        placeholder="DeepSeek"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                        API ачкычы
                      </label>
                      <input
                        type="password"
                        value={settings.deepseek_api_key}
                        onChange={(e) => setSettings({ ...settings, deepseek_api_key: e.target.value })}
                        className="w-full px-3 py-2 text-sm text-gray-900 bg-white/90 backdrop-blur-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent transition-all placeholder:text-gray-400"
                        placeholder="sk-..."
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                        Модели
                      </label>
                      <input
                        type="text"
                        value={settings.deepseek_model}
                        onChange={(e) => setSettings({ ...settings, deepseek_model: e.target.value })}
                        className="w-full px-3 py-2 text-sm text-gray-900 bg-white/90 backdrop-blur-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent transition-all placeholder:text-gray-400"
                        placeholder="deepseek-v4-pro"
                      />
                    </div>
                  </div>
                </div>
                </>
                )}
              </div>
            </div>

            {/* Кнопки действий */}
            <div className="sticky bottom-0 bg-white/80 backdrop-blur-md px-6 py-4 border-t-2 border-gray-300 flex items-center justify-end gap-3">
              <button
                onClick={() => setIsSettingsOpen(false)}
                className="px-6 py-2 bg-white/90 backdrop-blur-sm border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-all font-semibold text-sm shadow-md"
              >
                Жокко чыгаруу
              </button>
              <button
                onClick={saveSettings}
                disabled={settingsLoading}
                className="px-6 py-2 bg-gradient-to-r from-amber-600 to-orange-700 hover:from-amber-700 hover:to-orange-800 text-white rounded-lg shadow-lg hover:shadow-xl transition-all duration-200 font-semibold text-sm disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {settingsLoading ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                    <span>Сакталууда...</span>
                  </>
                ) : (
                  'Сактоо'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="flex flex-1 w-full max-w-3xl flex-col items-center justify-between py-32 px-16 sm:items-start mx-auto">
        {/* Ваш контент здесь */}
      </main>
    </div>
  );
}
