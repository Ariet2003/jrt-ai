# Changelog - История изменений БД

## [1.1.0] - 2026-08-07

### ✅ Добавлено
- **Поле `question_text`** в таблицу `questions`
  - Тип: TEXT (необязательное)
  - Назначение: Хранение текста вопроса
  - Теперь вопрос может содержать текст, картинку или оба варианта

### 🔄 Изменено
- Обновлены тестовые данные в `prisma/seed.ts` с реальными текстами вопросов
- Обновлена документация (`DATABASE_README.md`, `QUICK_START.md`)

### 📝 Примеры с новым полем

```typescript
// Вопрос только с текстом
{
  questionText: 'Чему равно 5 × 4?',
  imageUrl: null,
  questionType: 'MAT1',
  points: 2
}

// Вопрос только с картинкой
{
  questionText: null,
  imageUrl: 'https://example.com/geometry-problem.png',
  questionType: 'MAT2',
  points: 3
}

// Вопрос с текстом И картинкой
{
  questionText: 'Найдите площадь фигуры:',
  imageUrl: 'https://example.com/figure.png',
  questionType: 'MAT2',
  points: 3
}
```

## [1.0.0] - 2026-08-07

### 🎉 Первоначальный релиз
- Создана схема БД для теста ОРТ
- Таблицы: `questions`, `reading_texts`, `options`
- Енум `QuestionType` с типами: MAT1, MAT2, ANALOGY, READING_COMPREHENSION, GRAMMAR
- Настроено подключение к Neon PostgreSQL
- Созданы тестовые данные
