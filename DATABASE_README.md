# База данных для теста ОРТ - Готово! ✅

## Что было сделано

### 1. ✅ Установлены зависимости
- `prisma` - ORM для работы с БД
- `@prisma/client` - Клиент Prisma
- `@prisma/adapter-pg` - Адаптер для PostgreSQL
- `pg` - Драйвер PostgreSQL
- `tsx` - Для запуска TypeScript

### 2. ✅ Создана схема базы данных

**Таблицы:**

#### `questions` (вопросы)
- `id` - уникальный идентификатор
- `question_text` - текст вопроса (необязательно, может быть только картинка)
- `image_url` - ссылка на картинку (необязательно)
- `question_type` - тип вопроса (енум)
- `points` - баллы за вопрос
- `reading_text_id` - связь с текстом для чтения (только для READING_COMPREHENSION)
- `created_at`, `updated_at` - временные метки

#### `reading_texts` (тексты для чтения)
- `id` - уникальный идентификатор
- `text` - текст для чтения
- `created_at`, `updated_at` - временные метки

#### `options` (варианты ответов)
- `id` - уникальный идентификатор
- `question_id` - связь с вопросом
- `text_value` - текстовое значение (необязательно)
- `image_url` - ссылка на картинку (необязательно)
- `is_correct` - правильный ли ответ
- `created_at`, `updated_at` - временные метки

**Енум QuestionType:**
- `MAT1` - Математика 1
- `MAT2` - Математика 2
- `ANALOGY` - Аналогия
- `READING_COMPREHENSION` - Чтение и понимание
- `GRAMMAR` - Грамматика

### 3. ✅ Применена миграция к базе данных Neon
База данных успешно создана и готова к использованию!

### 4. ✅ Создан seed с тестовыми данными
Заполнено:
- 7 вопросов (по всем типам)
- 28 вариантов ответов
- 1 текст для чтения с 3 вопросами

### 5. ✅ Настроен .env файл
```env
DATABASE_URL="postgresql://neondb_owner:npg_Cne4tBFkJh7N@ep-quiet-fire-aympyz7f-pooler.c-5.us-east-2.aws.neon.tech/neondb?sslmode=verify-full"
```

## Файлы проекта

```
jrt-ai/
├── prisma/
│   ├── schema.prisma          # Схема БД
│   ├── seed.ts                # Тестовые данные
│   └── migrations/            # Миграции
│       └── 20260807202727_init/
│           └── migration.sql
├── lib/
│   └── prisma.ts              # Singleton клиента Prisma
├── .env                       # Переменные окружения
├── prisma.config.ts           # Конфигурация Prisma
├── DATABASE_EXAMPLES.md       # Примеры использования
└── DATABASE_README.md         # Этот файл
```

## Как использовать

### Посмотреть данные в Prisma Studio
```bash
npx prisma studio
```
Откроется браузер с визуальным редактором БД на http://localhost:5555

### Запустить seed повторно
```bash
npx prisma db seed
```

### Создать новую миграцию после изменения схемы
```bash
npx prisma migrate dev --name описание_изменений
```

### Использовать в коде

```typescript
import { prisma } from '@/lib/prisma'

// Получить все вопросы
const questions = await prisma.question.findMany({
  include: {
    options: true,
    readingText: true
  }
})

// Создать новый вопрос
const newQuestion = await prisma.question.create({
  data: {
    questionType: 'MAT1',
    points: 2,
    options: {
      create: [
        { textValue: '10', isCorrect: false },
        { textValue: '20', isCorrect: true },
        { textValue: '30', isCorrect: false },
        { textValue: '40', isCorrect: false },
      ]
    }
  }
})
```

## Примеры запросов

Все примеры находятся в файле `DATABASE_EXAMPLES.md`

## Структура данных

### Вопрос с текстовыми вариантами
```typescript
{
  id: 1,
  questionText: 'Чему равно 5 × 4?',
  questionType: 'MAT1',
  points: 2,
  imageUrl: null,
  options: [
    { id: 1, textValue: '15', imageUrl: null, isCorrect: false },
    { id: 2, textValue: '20', imageUrl: null, isCorrect: true },
    { id: 3, textValue: '25', imageUrl: null, isCorrect: false },
    { id: 4, textValue: '30', imageUrl: null, isCorrect: false },
  ]
}
```

### Вопрос с картинками в вариантах
```typescript
{
  id: 5,
  questionText: 'Какая фигура продолжит последовательность?',
  questionType: 'MAT2',
  points: 3,
  imageUrl: 'https://example.com/question.png',
  options: [
    { id: 17, textValue: null, imageUrl: 'https://example.com/option-a.png', isCorrect: false },
    { id: 18, textValue: null, imageUrl: 'https://example.com/option-b.png', isCorrect: true },
    { id: 19, textValue: null, imageUrl: 'https://example.com/option-c.png', isCorrect: false },
    { id: 20, textValue: null, imageUrl: 'https://example.com/option-d.png', isCorrect: false },
  ]
}
```

### Текст для чтения с вопросами
```typescript
{
  id: 1,
  text: 'Кыргызстан — горная страна...',
  questions: [
    {
      id: 5,
      questionText: 'Какой город является столицей Кыргызстана?',
      questionType: 'READING_COMPREHENSION',
      points: 2,
      options: [...]
    },
    {
      id: 6,
      questionText: 'Какие горные хребты занимают большую часть территории?',
      questionType: 'READING_COMPREHENSION',
      points: 2,
      options: [...]
    }
  ]
}
```

## Типы TypeScript

Prisma автоматически генерирует TypeScript типы:

```typescript
import { Question, Option, ReadingText, QuestionType } from '@prisma/client'

// Вопрос с вариантами
type QuestionWithOptions = Question & {
  options: Option[]
}

// Текст с вопросами
type ReadingTextWithQuestions = ReadingText & {
  questions: QuestionWithOptions[]
}
```

## Команды Prisma

```bash
# Открыть Prisma Studio (визуальный редактор)
npx prisma studio

# Заполнить БД тестовыми данными
npx prisma db seed

# Создать миграцию
npx prisma migrate dev --name описание

# Применить миграции в продакшене
npx prisma migrate deploy

# Сгенерировать Prisma Client
npx prisma generate

# Форматировать schema.prisma
npx prisma format

# Посмотреть статус миграций
npx prisma migrate status

# Сбросить БД (удалить все данные)
npx prisma migrate reset
```

## Следующие шаги

1. **Посмотреть данные**: `npx prisma studio`
2. **Изучить примеры**: Открыть `DATABASE_EXAMPLES.md`
3. **Создать API**: Примеры API routes есть в `DATABASE_EXAMPLES.md`
4. **Добавить больше данных**: Отредактировать `prisma/seed.ts` и запустить `npx prisma db seed`

## Безопасность

⚠️ **Важно**: Файл `.env` содержит чувствительные данные (DATABASE_URL). Убедитесь, что он добавлен в `.gitignore`!

```bash
# Проверить что .env в gitignore
cat .gitignore | grep .env
```

Если `.env` НЕ в `.gitignore`, добавьте его:
```bash
echo ".env" >> .gitignore
```

## Готово! 🎉

База данных для теста ОРТ полностью настроена и готова к использованию!
