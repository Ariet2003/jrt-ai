"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { ModelPrice } from "@/lib/ai/pricing";
import { Button, CARD, CloseIcon, IconButton, PANEL } from "../components/ui/controls";

interface Row {
  model: string;
  input: string;
  output: string;
}

const CELL =
  "w-full rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5 text-right font-mono text-sm tabular-nums text-white placeholder:text-white/25 focus:border-amber-400/70 focus:outline-none focus:ring-2 focus:ring-amber-400/20";

/**
 * Окно «Баалар»: цена каждой модели за 1 млн токенов.
 * Сохраняется в настройку model_prices; можно пересчитать прошлые прогоны.
 */
export default function PricesPanel({
  prices,
  defaultPrices,
  models,
  onClose,
}: {
  prices: Record<string, ModelPrice>;
  defaultPrices: Record<string, ModelPrice>;
  models: string[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>(() =>
    models.map((model) => ({
      model,
      input: prices[model] ? String(prices[model].input) : "",
      output: prices[model] ? String(prices[model].output) : "",
    }))
  );
  const [newModel, setNewModel] = useState("");
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  const invalid = useMemo(
    () =>
      rows.some((r) => {
        const filled = r.input.trim() !== "" || r.output.trim() !== "";
        if (!filled) return false;
        const i = Number(r.input);
        const o = Number(r.output);
        return !(Number.isFinite(i) && Number.isFinite(o) && i >= 0 && o >= 0 && r.input.trim() && r.output.trim());
      }),
    [rows]
  );

  const update = (index: number, patch: Partial<Row>) => {
    setState("idle");
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  const save = async (recalculate: boolean) => {
    setState("saving");
    setMessage(null);
    const value: Record<string, { input: number; output: number }> = {};
    for (const row of rows) {
      if (row.input.trim() === "" || row.output.trim() === "") continue;
      value[row.model] = { input: Number(row.input), output: Number(row.output) };
    }
    try {
      const response = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model_prices: JSON.stringify(value) }),
      });
      if (!response.ok) throw new Error("Сакталган жок");
      if (recalculate) {
        const r = await fetch("/api/runs/recalculate", { method: "POST" });
        const data = await r.json();
        if (!r.ok) throw new Error(data.details || data.error || "Кайра эсептелген жок");
        setMessage(`${data.updated} жооптун баасы кайра эсептелди`);
      }
      setState("saved");
      router.refresh();
    } catch (e) {
      setState("error");
      setMessage(e instanceof Error ? e.message : "Ката");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-6" onClick={onClose}>
      <div
        className={`flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl ${PANEL}`}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-label="Моделдердин баалары"
      >
        <div className="flex items-start gap-3 border-b border-white/10 px-5 py-4 sm:px-6">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold">Моделдердин баалары</h2>
            <p className="mt-0.5 text-sm text-white/50">
              Доллар менен 1 млн токен үчүн. Баасы жок моделдин чыгымы эсептелбейт.
            </p>
          </div>
          <IconButton onClick={onClose} aria-label="Жабуу">
            <CloseIcon />
          </IconButton>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6">
          <div className="grid grid-cols-[minmax(0,1fr)_92px_92px] items-center gap-x-2 gap-y-2 text-sm">
            <div className="text-[11px] font-medium uppercase tracking-wider text-white/40">Модель</div>
            <div className="text-right text-[11px] font-medium uppercase tracking-wider text-white/40">Кирүү</div>
            <div className="text-right text-[11px] font-medium uppercase tracking-wider text-white/40">Чыгуу</div>
            {rows.map((row, index) => {
              const def = defaultPrices[row.model];
              return (
                <div key={row.model} className="contents">
                  <div className="min-w-0">
                    <div className="truncate font-mono text-[13px] text-white/90">{row.model}</div>
                    {def && <div className="text-[11px] text-white/35">Anthropic таблицасы: ${def.input} / ${def.output}</div>}
                  </div>
                  <input
                    inputMode="decimal"
                    value={row.input}
                    placeholder="—"
                    onChange={(e) => update(index, { input: e.target.value.replace(",", ".") })}
                    className={CELL}
                    aria-label={`${row.model} кирүү баасы`}
                  />
                  <input
                    inputMode="decimal"
                    value={row.output}
                    placeholder="—"
                    onChange={(e) => update(index, { output: e.target.value.replace(",", ".") })}
                    className={CELL}
                    aria-label={`${row.model} чыгуу баасы`}
                  />
                </div>
              );
            })}
          </div>

          <div className={`mt-4 flex gap-2 p-2 ${CARD}`}>
            <input
              value={newModel}
              onChange={(e) => setNewModel(e.target.value)}
              placeholder="Башка модель, мисалы gpt-..."
              className="min-w-0 flex-1 bg-transparent px-2 text-sm text-white placeholder:text-white/30 focus:outline-none"
            />
            <Button
              onClick={() => {
                const model = newModel.trim();
                if (!model || rows.some((r) => r.model === model)) return;
                setRows((current) => [...current, { model, input: "", output: "" }]);
                setNewModel("");
              }}
            >
              Кошуу
            </Button>
          </div>

          <p className="mt-4 text-xs leading-relaxed text-white/40">
            Жооптун баасы жооп келген учурда эсептелип сакталат. Жаңы баалар келерки жоопторго колдонулат; мурунку
            прогондорду да жаңы баа менен эсептөө үчүн «Сактап, кайра эсептөө» баскычын басыңыз. Чыгуу токендерине
            моделдин ой жүгүртүүсү да кирет.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-white/10 px-5 py-4 sm:px-6">
          {message && (
            <span className={`mr-auto text-sm ${state === "error" ? "text-rose-300" : "text-emerald-300"}`}>{message}</span>
          )}
          {!message && state === "saved" && <span className="mr-auto text-sm text-emerald-300">Сакталды</span>}
          <Button disabled={invalid || state === "saving"} onClick={() => save(true)}>
            Сактап, кайра эсептөө
          </Button>
          <Button kind="primary" disabled={invalid || state === "saving"} onClick={() => save(false)}>
            {state === "saving" ? "Сакталууда…" : "Сактоо"}
          </Button>
        </div>
      </div>
    </div>
  );
}
