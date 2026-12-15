"use client";

import { useCallback, useState, useRef, useEffect } from "react";
import TestRunner from "./components/TestRunner";
import Link from "next/link";
import QuestionBank from "./components/exam/QuestionBank";
import { SUBJECTS } from "@/lib/test-config";
import { ANTHROPIC_ONLY_LINEUP, DEFAULT_AI_MODE } from "@/lib/ai/lineup";
import { PROVIDER_BRANDS, type ProviderKey } from "./components/classroom/brand";
import { Button, CARD, ChoiceCard, CloseIcon, Field, IconButton, PANEL } from "./components/ui/controls";

type ProviderField = 'openai' | 'anthropic' | 'google' | 'deepseek';

/** Поля компаний в режиме «каждая компания со своим ключом» */
const PROVIDER_FORMS: { key: ProviderField; provider: ProviderKey; title: string; keyHint: string; modelHint: string }[] = [
  { key: 'openai', provider: 'OPENAI', title: 'OpenAI (ChatGPT)', keyHint: 'sk-...', modelHint: 'gpt-6.3-astra' },
  { key: 'anthropic', provider: 'ANTHROPIC', title: 'Anthropic (Claude)', keyHint: 'sk-ant-...', modelHint: 'claude-fable-5-2' },
  { key: 'google', provider: 'GOOGLE', title: 'Google (Gemini)', keyHint: 'AIza...', modelHint: 'gemini-4-argon' },
  { key: 'deepseek', provider: 'DEEPSEEK', title: 'DeepSeek', keyHint: 'sk-...', modelHint: 'deepseek-v4-pro' },
];

function ProviderTitle({ accent, title }: { accent: string; title: string }) {
  return (
    <h3 className="flex items-center gap-2 text-sm font-semibold text-white/90">
      <span className="h-2 w-2 rounded-full" style={{ background: accent, boxShadow: `0 0 10px ${accent}` }} />
      {title}
    </h3>
  );
}

function GearIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
      />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  );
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
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [bankType, setBankType] = useState<string | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saved' | 'error'>('idle');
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
    setSaveState('idle');
    try {
      const response = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      
      if (response.ok) {
        window.dispatchEvent(new Event('jrt-settings-saved'));
        setSaveState('saved');
        setIsSettingsOpen(false);
      } else {
        setSaveState('error');
      }
    } catch (error) {
      console.error('Error saving settings:', error);
      setSaveState('error');
    } finally {
      setSettingsLoading(false);
    }
  };

  // Сообщение «сохранено» само исчезает через пару секунд
  useEffect(() => {
    if (saveState !== 'saved') return;
    const timer = window.setTimeout(() => setSaveState('idle'), 2600);
    return () => window.clearTimeout(timer);
  }, [saveState]);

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
        {/* История прогонов */}
        <Link
          href="/runs"
          className="flex items-center gap-2 px-3 sm:px-4 py-2.5 rounded-xl text-sm font-medium border border-white/10 bg-[#14100d]/75 backdrop-blur-xl text-white shadow-2xl hover:bg-[#1d1713]/85 transition"
          title="Прогондордун тарыхы"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span className="hidden sm:inline">Тарых</span>
        </Link>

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
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-md sm:p-6"
          onClick={() => setIsSettingsOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Жасалма интеллект тууралоолору"
            className={`relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl ${PANEL}`}
            onClick={(event) => event.stopPropagation()}
          >
            {/* Заголовок */}
            <div className="flex items-center gap-3 border-b border-white/[0.08] px-5 py-4 sm:px-6">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-600 text-black shadow-lg shadow-orange-950/40">
                <GearIcon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-lg font-semibold tracking-tight">Жасалма интеллект тууралоолору</h2>
                <p className="truncate text-xs text-white/45">Ачкычтар серверде сакталат, браузерге берилбейт</p>
              </div>
              <IconButton onClick={() => setIsSettingsOpen(false)} aria-label="Жабуу" title="Жабуу">
                <CloseIcon />
              </IconButton>
            </div>

            {/* Форма настроек */}
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5 sm:p-6">
              {/* Режим: все через Claude API или каждая компания со своим ключом */}
              <section className={`${CARD} p-4 sm:p-5`}>
                <h3 className="mb-3 text-sm font-semibold text-white/90">Катышуучулар кайсы API аркылуу иштейт</h3>
                <div role="radiogroup" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {[
                    { value: 'anthropic_only', title: 'Баары Claude API аркылуу', hint: 'Бир Anthropic ачкычы, 4 башка модель' },
                    { value: 'per_provider', title: 'Ар бир компания өзүнчө', hint: 'OpenAI, Anthropic, Google, DeepSeek ачкычтары' },
                  ].map((mode) => (
                    <ChoiceCard
                      key={mode.value}
                      selected={settings.ai_mode === mode.value}
                      title={mode.title}
                      hint={mode.hint}
                      onSelect={() => setSettings({ ...settings, ai_mode: mode.value })}
                    />
                  ))}
                </div>
              </section>

              {settings.ai_mode !== 'per_provider' ? (
                <section className={`${CARD} space-y-4 p-4 sm:p-5`}>
                  <ProviderTitle accent={PROVIDER_BRANDS.ANTHROPIC.accent} title="Anthropic API ачкычы" />
                  <Field
                    label="API ачкычы"
                    type="password"
                    value={settings.anthropic_api_key}
                    onChange={(e) => setSettings({ ...settings, anthropic_api_key: e.target.value })}
                    placeholder="sk-ant-..."
                    autoComplete="off"
                  />
                  <div>
                    <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/45">
                      Класстагы катышуучулар
                    </div>
                    <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {Object.entries(ANTHROPIC_ONLY_LINEUP).map(([provider, seat]) => (
                        <li
                          key={seat.model}
                          className="flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-black/20 px-3 py-2 text-sm"
                        >
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ background: PROVIDER_BRANDS[provider as ProviderKey]?.accent ?? '#f59e0b' }}
                          />
                          <span className="font-semibold text-white/90">{seat.name}</span>
                          <span className="ml-auto truncate font-mono text-[11px] text-white/40">{seat.model}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </section>
              ) : (
                PROVIDER_FORMS.map((form) => (
                  <section key={form.key} className={`${CARD} space-y-3 p-4 sm:p-5`}>
                    <ProviderTitle accent={PROVIDER_BRANDS[form.provider].accent} title={form.title} />
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Field
                        label="Аталышы"
                        value={settings[`${form.key}_name`]}
                        onChange={(e) => setSettings({ ...settings, [`${form.key}_name`]: e.target.value })}
                        placeholder={PROVIDER_BRANDS[form.provider].name}
                      />
                      <Field
                        label="Модели"
                        value={settings[`${form.key}_model`]}
                        onChange={(e) => setSettings({ ...settings, [`${form.key}_model`]: e.target.value })}
                        placeholder={form.modelHint}
                      />
                    </div>
                    <Field
                      label="API ачкычы"
                      type="password"
                      value={settings[`${form.key}_api_key`]}
                      onChange={(e) => setSettings({ ...settings, [`${form.key}_api_key`]: e.target.value })}
                      placeholder={form.keyHint}
                      autoComplete="off"
                    />
                  </section>
                ))
              )}
            </div>

            {/* Кнопки действий */}
            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-white/[0.08] px-5 py-4 sm:px-6">
              {saveState === 'error' && (
                <span className="mr-auto text-sm text-rose-300">Тууралоолорду сактоодо ката кетти</span>
              )}
              <Button onClick={() => setIsSettingsOpen(false)}>Жокко чыгаруу</Button>
              <Button kind="primary" onClick={saveSettings} disabled={settingsLoading}>
                {settingsLoading ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-black/25 border-t-black" />
                    Сакталууда...
                  </>
                ) : (
                  'Сактоо'
                )}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Сообщение после сохранения */}
      {saveState === 'saved' && (
        <div className="fixed bottom-6 left-1/2 z-[60] -translate-x-1/2">
          <div className={`flex items-center gap-2.5 rounded-2xl px-4 py-3 text-sm font-medium ${PANEL}`}>
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-400 text-black">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
              </svg>
            </span>
            Тууралоолор ийгиликтүү сакталды
          </div>
        </div>
      )}

      <main className="flex flex-1 w-full max-w-3xl flex-col items-center justify-between py-32 px-16 sm:items-start mx-auto">
        {/* Ваш контент здесь */}
      </main>
    </div>
  );
}
