"use client";

import { useCallback, useState, useRef, useEffect } from "react";
import TestRunner from "./components/TestRunner";
import QuestionBank from "./components/exam/QuestionBank";
import { SUBJECTS } from "@/lib/test-config";
import { ANTHROPIC_ONLY_LINEUP, DEFAULT_AI_MODE } from "@/lib/ai/lineup";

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
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [bankType, setBankType] = useState<string | null>(null);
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

  const handleSubjectClick = (questionType: string) => {
    setIsDropdownOpen(false);
    setBankType(questionType);
  };

  const closeBank = useCallback(() => setBankType(null), []);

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
    if (isSettingsOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isSettingsOpen]);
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
            {SUBJECTS.map((subject) => (
              <button
                key={subject.questionType}
                onClick={() => {
                  handleSubjectClick(subject.questionType);
                }}
                className="group w-full text-left px-4 py-3 hover:bg-white/10 text-white/85 hover:text-amber-300 font-medium transition-all duration-200 flex items-center gap-3 text-sm border-b border-white/5 last:border-b-0"
              >
                {/* Точка-индикатор */}
                <span className="w-2 h-2 rounded-full bg-amber-400/70 group-hover:bg-amber-300 transition-colors"></span>
                <span className="flex-1">{subject.title}</span>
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

      <QuestionBank
        open={bankType !== null}
        initialType={bankType ?? undefined}
        onClose={closeBank}
      />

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
