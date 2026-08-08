# Примеры использования БД для теста ОРТ

## Структура базы данных

### Таблицы:
1. **questions** - Вопросы теста
2. **reading_texts** - Тексты для чтения и понимания
3. **options** - Варианты ответов

### Енум QuestionType:
- `MAT1` - Математика 1
- `MAT2` - Математика 2
- `ANALOGY` - Аналогия
- `READING_COMPREHENSION` - Чтение и понимание
- `GRAMMAR` - Грамматика

## Примеры использования

### 1. Создать вопрос по математике с вариантами ответов

```typescript
import { prisma } from '@/lib/prisma'

const mathQuestion = await prisma.question.create({
  data: {
    questionType: 'MAT1',
    points: 2,
    imageUrl: 'https://example.com/math-problem.png', // необязательно
    options: {
      create: [
        { textValue: '15', isCorrect: false },
        { textValue: '20', isCorrect: true },
        { textValue: '25', isCorrect: false },
        { textValue: '30', isCorrect: false },
      ]
    }
  },
  include: {
    options: true
  }
})
```

### 2. Создать вопрос по аналогии

```typescript
const analogyQuestion = await prisma.question.create({
  data: {
    questionType: 'ANALOGY',
    points: 1,
    options: {
      create: [
        { textValue: 'Дом', isCorrect: false },
        { textValue: 'Мебель', isCorrect: false },
        { textValue: 'Комната', isCorrect: true },
        { textValue: 'Здание', isCorrect: false },
      ]
    }
  }
})
```

### 3. Создать текст для чтения с вопросами

```typescript
const readingText = await prisma.readingText.create({
  data: {
    text: `Кыргызстан — горная страна в Центральной Азии. 
    Столица — город Бишкек. Большую часть территории 
    занимают горные хребты Тянь-Шаня и Памиро-Алая...`,
    questions: {
      create: [
        {
          questionType: 'READING_COMPREHENSION',
          points: 2,
          options: {
            create: [
              { textValue: 'Бишкек', isCorrect: true },
              { textValue: 'Ош', isCorrect: false },
              { textValue: 'Джалал-Абад', isCorrect: false },
              { textValue: 'Каракол', isCorrect: false },
            ]
          }
        },
        {
          questionType: 'READING_COMPREHENSION',
          points: 2,
          options: {
            create: [
              { textValue: 'Тянь-Шань', isCorrect: true },
              { textValue: 'Кавказ', isCorrect: false },
              { textValue: 'Урал', isCorrect: false },
              { textValue: 'Алтай', isCorrect: false },
            ]
          }
        }
      ]
    }
  },
  include: {
    questions: {
      include: {
        options: true
      }
    }
  }
})
```

### 4. Создать вопрос с картинкой в ответах

```typescript
const visualQuestion = await prisma.question.create({
  data: {
    questionType: 'MAT2',
    points: 3,
    imageUrl: 'https://example.com/geometry-problem.png',
    options: {
      create: [
        { imageUrl: 'https://example.com/option-a.png', isCorrect: false },
        { imageUrl: 'https://example.com/option-b.png', isCorrect: true },
        { imageUrl: 'https://example.com/option-c.png', isCorrect: false },
        { imageUrl: 'https://example.com/option-d.png', isCorrect: false },
      ]
    }
  }
})
```

### 5. Получить все вопросы определенного типа

```typescript
const mathQuestions = await prisma.question.findMany({
  where: {
    questionType: 'MAT1'
  },
  include: {
    options: true
  }
})
```

### 6. Получить случайные вопросы для теста

```typescript
// Получить 5 случайных вопросов по математике
const randomMathQuestions = await prisma.$queryRaw`
  SELECT * FROM questions 
  WHERE question_type = 'MAT1' 
  ORDER BY RANDOM() 
  LIMIT 5
`

// Или через Prisma
const allMathQuestions = await prisma.question.findMany({
  where: { questionType: 'MAT1' },
  include: { options: true }
})
const shuffled = allMathQuestions.sort(() => 0.5 - Math.random()).slice(0, 5)
```

### 7. Получить текст для чтения с вопросами

```typescript
const readingWithQuestions = await prisma.readingText.findUnique({
  where: { id: 1 },
  include: {
    questions: {
      include: {
        options: true
      }
    }
  }
})
```

### 8. Получить статистику по типам вопросов

```typescript
const stats = await prisma.question.groupBy({
  by: ['questionType'],
  _count: {
    id: true
  },
  _sum: {
    points: true
  }
})

// Результат:
// [
//   { questionType: 'MAT1', _count: { id: 50 }, _sum: { points: 100 } },
//   { questionType: 'ANALOGY', _count: { id: 30 }, _sum: { points: 30 } },
//   ...
// ]
```

### 9. Обновить вопрос

```typescript
const updatedQuestion = await prisma.question.update({
  where: { id: 1 },
  data: {
    points: 3,
    imageUrl: 'https://example.com/new-image.png'
  }
})
```

### 10. Удалить вопрос (каскадно удалит и варианты ответов)

```typescript
await prisma.question.delete({
  where: { id: 1 }
})
```

### 11. Проверить ответ пользователя

```typescript
async function checkAnswer(questionId: number, optionId: number) {
  const option = await prisma.option.findUnique({
    where: { id: optionId },
    include: {
      question: true
    }
  })
  
  if (!option || option.questionId !== questionId) {
    throw new Error('Вариант ответа не найден')
  }
  
  return {
    correct: option.isCorrect,
    points: option.isCorrect ? option.question.points : 0
  }
}
```

### 12. Получить полный тест (микс вопросов разных типов)

```typescript
async function generateTest() {
  const test = {
    mat1: await prisma.question.findMany({
      where: { questionType: 'MAT1' },
      include: { options: true },
      take: 10
    }),
    mat2: await prisma.question.findMany({
      where: { questionType: 'MAT2' },
      include: { options: true },
      take: 10
    }),
    analogy: await prisma.question.findMany({
      where: { questionType: 'ANALOGY' },
      include: { options: true },
      take: 15
    }),
    grammar: await prisma.question.findMany({
      where: { questionType: 'GRAMMAR' },
      include: { options: true },
      take: 10
    }),
    reading: await prisma.readingText.findMany({
      include: {
        questions: {
          include: {
            options: true
          }
        }
      },
      take: 3
    })
  }
  
  // Подсчет общих баллов
  const totalPoints = [
    ...test.mat1,
    ...test.mat2,
    ...test.analogy,
    ...test.grammar,
    ...test.reading.flatMap(r => r.questions)
  ].reduce((sum, q) => sum + q.points, 0)
  
  return { ...test, totalPoints }
}
```

## API Routes примеры (Next.js)

### GET /api/questions - Получить все вопросы

```typescript
// app/api/questions/route.ts
import { prisma } from '@/lib/prisma'
import { NextResponse } from 'next/server'

export async function GET() {
  const questions = await prisma.question.findMany({
    include: {
      options: true,
      readingText: true
    }
  })
  return NextResponse.json(questions)
}
```

### POST /api/questions - Создать вопрос

```typescript
// app/api/questions/route.ts
export async function POST(request: Request) {
  const body = await request.json()
  
  const question = await prisma.question.create({
    data: {
      questionType: body.questionType,
      points: body.points,
      imageUrl: body.imageUrl,
      readingTextId: body.readingTextId,
      options: {
        create: body.options
      }
    },
    include: {
      options: true
    }
  })
  
  return NextResponse.json(question)
}
```

### POST /api/check-answer - Проверить ответ

```typescript
// app/api/check-answer/route.ts
import { prisma } from '@/lib/prisma'
import { NextResponse } from 'next/server'

export async function POST(request: Request) {
  const { questionId, optionId } = await request.json()
  
  const option = await prisma.option.findUnique({
    where: { id: optionId },
    include: { question: true }
  })
  
  if (!option || option.questionId !== questionId) {
    return NextResponse.json(
      { error: 'Вариант ответа не найден' },
      { status: 404 }
    )
  }
  
  return NextResponse.json({
    correct: option.isCorrect,
    points: option.isCorrect ? option.question.points : 0
  })
}
```

## Типы TypeScript (автоматически генерируются)

```typescript
import { Question, Option, ReadingText, QuestionType } from '@prisma/client'

// Вопрос с вариантами ответов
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
# Создать миграцию после изменения схемы
npx prisma migrate dev --name description

# Применить миграции в продакшене
npx prisma migrate deploy

# Открыть Prisma Studio (визуальный редактор БД)
npx prisma studio

# Сгенерировать Prisma Client
npx prisma generate

# Форматировать schema.prisma
npx prisma format

# Просмотреть состояние миграций
npx prisma migrate status
```
