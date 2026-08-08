import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { Pool } from 'pg'

const pool = new Pool({ connectionString: process.env.DATABASE_URL })
const adapter = new PrismaPg(pool)
const prisma = new PrismaClient({ adapter })

async function main() {
  console.log('🌱 Начинаем заполнение БД тестовыми данными...')

  // Удаляем существующие данные
  await prisma.option.deleteMany()
  await prisma.question.deleteMany()
  await prisma.readingText.deleteMany()

  // 1. Создаем вопросы по математике 1
  console.log('📐 Создаем вопросы по математике 1...')
  const mathQuestion1 = await prisma.question.create({
    data: {
      questionText: 'Чему равно 5 × 4?',
      questionType: 'MAT1',
      points: 2,
      options: {
        create: [
          { textValue: '15', isCorrect: false },
          { textValue: '20', isCorrect: true },
          { textValue: '25', isCorrect: false },
          { textValue: '30', isCorrect: false },
        ]
      }
    }
  })

  // 2. Создаем вопросы по математике 2
  console.log('📊 Создаем вопросы по математике 2...')
  const mathQuestion2 = await prisma.question.create({
    data: {
      questionText: 'Если x + 12 = 60, чему равен x?',
      questionType: 'MAT2',
      points: 3,
      options: {
        create: [
          { textValue: '36', isCorrect: false },
          { textValue: '48', isCorrect: true },
          { textValue: '52', isCorrect: false },
          { textValue: '64', isCorrect: false },
        ]
      }
    }
  })

  // 3. Создаем вопросы по аналогиям
  console.log('🔄 Создаем вопросы по аналогиям...')
  const analogyQuestion = await prisma.question.create({
    data: {
      questionText: 'КНИГА относится к ЧТЕНИЮ, как ВИЛКА относится к:',
      questionType: 'ANALOGY',
      points: 1,
      options: {
        create: [
          { textValue: 'Тарелке', isCorrect: false },
          { textValue: 'Еде', isCorrect: true },
          { textValue: 'Ножу', isCorrect: false },
          { textValue: 'Столу', isCorrect: false },
        ]
      }
    }
  })

  // 4. Создаем вопросы по грамматике
  console.log('📝 Создаем вопросы по грамматике...')
  const grammarQuestion = await prisma.question.create({
    data: {
      questionText: 'Выберите правильное написание: Он ___ в магазин.',
      questionType: 'GRAMMAR',
      points: 1,
      options: {
        create: [
          { textValue: 'пошел', isCorrect: false },
          { textValue: 'пошёл', isCorrect: true },
          { textValue: 'пошол', isCorrect: false },
          { textValue: 'пашол', isCorrect: false },
        ]
      }
    }
  })

  // 5. Создаем текст для чтения с вопросами
  console.log('📖 Создаем текст для чтения с вопросами...')
  const readingText = await prisma.readingText.create({
    data: {
      text: `Кыргызстан — горная страна в Центральной Азии. Столица — город Бишкек. 
Большую часть территории занимают горные хребты Тянь-Шаня и Памиро-Алая. 
Самая высокая точка — пик Победы (7439 м). В стране много озёр, самое известное — Иссык-Куль.
Кыргызстан получил независимость в 1991 году после распада СССР.`,
      questions: {
        create: [
          {
            questionText: 'Какой город является столицей Кыргызстана?',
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
            questionText: 'Какие горные хребты занимают большую часть территории Кыргызстана?',
            questionType: 'READING_COMPREHENSION',
            points: 2,
            options: {
              create: [
                { textValue: 'Тянь-Шань и Памиро-Алай', isCorrect: true },
                { textValue: 'Кавказ и Урал', isCorrect: false },
                { textValue: 'Алтай и Саяны', isCorrect: false },
                { textValue: 'Гималаи и Каракорум', isCorrect: false },
              ]
            }
          },
          {
            questionText: 'В каком году Кыргызстан получил независимость?',
            questionType: 'READING_COMPREHENSION',
            points: 2,
            options: {
              create: [
                { textValue: '1989', isCorrect: false },
                { textValue: '1990', isCorrect: false },
                { textValue: '1991', isCorrect: true },
                { textValue: '1992', isCorrect: false },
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

  console.log('✅ База данных успешно заполнена!')
  console.log(`
📊 Создано:
- ${await prisma.question.count()} вопросов
- ${await prisma.option.count()} вариантов ответов
- ${await prisma.readingText.count()} текстов для чтения
  `)
}

main()
  .catch((e) => {
    console.error('❌ Ошибка при заполнении БД:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
