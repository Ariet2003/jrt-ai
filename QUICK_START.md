# Быстрый старт - База данных ОРТ

## ✅ Всё готово!

База данных создана и заполнена тестовыми данными.

## 📊 Схема БД

### Таблицы:

**questions** (вопросы):
- id
- question_text (текст вопроса, необязательно)
- image_url (картинка, необязательно)
- question_type (енум: MAT1, MAT2, ANALOGY, READING_COMPREHENSION, GRAMMAR)
- points
- reading_text_id (только для чтения)

**reading_texts** (тексты для чтения):
- id
- text

**options** (варианты ответов):
- id
- question_id
- text_value (необязательно)
- image_url (необязательно)
- is_correct

## 🚀 Команды

```bash
# Посмотреть данные визуально
npx prisma studio

# Заполнить БД тестовыми данными снова
npx prisma db seed

# Создать миграцию после изменения schema.prisma
npx prisma migrate dev --name описание
```

## 💻 Использование в коде

```typescript
import { prisma } from '@/lib/prisma'

// Получить все вопросы типа MAT1
const mathQuestions = await prisma.question.findMany({
  where: { questionType: 'MAT1' },
  include: { options: true }
})

// Создать вопрос
const question = await prisma.question.create({
  data: {
    questionText: 'НЕБО относится к СИНЕМУ, как ТРАВА относится к:',
    questionType: 'ANALOGY',
    points: 1,
    options: {
      create: [
        { textValue: 'Желтому', isCorrect: false },
        { textValue: 'Зеленому', isCorrect: true },
        { textValue: 'Красному', isCorrect: false },
        { textValue: 'Белому', isCorrect: false },
      ]
    }
  }
})

// Проверить ответ
const option = await prisma.option.findUnique({
  where: { id: optionId },
  include: { question: true }
})
const isCorrect = option?.isCorrect
const points = isCorrect ? option.question.points : 0
```

## 📚 Документация

- **DATABASE_README.md** - Полная документация
- **DATABASE_EXAMPLES.md** - Все примеры использования
- **prisma/schema.prisma** - Схема БД

## 🔗 База данных

✅ Подключено к: Neon PostgreSQL
✅ Миграции применены
✅ Тестовые данные загружены (7 вопросов, 28 вариантов ответов)

---

**Prisma Studio запущен** → http://localhost:5555
