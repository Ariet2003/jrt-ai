import { PrismaClient, QuestionType } from '@prisma/client';
import { Pool, neonConfig } from '@neondatabase/serverless';
import { PrismaNeon } from '@prisma/adapter-neon';
import ws from 'ws';

neonConfig.webSocketConstructor = ws;

const connectionString = process.env.DATABASE_URL!;
const pool = new Pool({ connectionString });
const adapter = new PrismaNeon(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('Seeding questions...');

  // Математика 1
  await prisma.question.create({
    data: {
      questionText: 'Квадраттык теңдеме чыгарыңыз: $x^2 + 5x + 6 = 0$',
      questionType: QuestionType.MAT1,
      points: 2,
      options: {
        create: [
          { textValue: '$x = -2$ жана $x = -3$', isCorrect: true },
          { textValue: '$x = 2$ жана $x = 3$', isCorrect: false },
          { textValue: '$x = -1$ жана $x = -6$', isCorrect: false },
          { textValue: '$x = 1$ жана $x = 6$', isCorrect: false },
        ],
      },
    },
  });

  await prisma.question.create({
    data: {
      questionText: 'Интегралды эсептегиле: $$\\int_{0}^{1} x^2 dx$$',
      questionType: QuestionType.MAT1,
      points: 3,
      options: {
        create: [
          { textValue: '$\\frac{1}{3}$', isCorrect: true },
          { textValue: '$\\frac{1}{2}$', isCorrect: false },
          { textValue: '$1$', isCorrect: false },
          { textValue: '$\\frac{2}{3}$', isCorrect: false },
        ],
      },
    },
  });

  // Математика 2
  await prisma.question.create({
    data: {
      questionText: 'Теңдемени чыгарыңыз: $2x + 3 = 7$',
      questionType: QuestionType.MAT2,
      points: 1,
      options: {
        create: [
          { textValue: '$x = 2$', isCorrect: true },
          { textValue: '$x = 3$', isCorrect: false },
          { textValue: '$x = 4$', isCorrect: false },
          { textValue: '$x = 5$', isCorrect: false },
        ],
      },
    },
  });

  await prisma.question.create({
    data: {
      questionText: 'Пифагор теоремасы боюнча табыңыз: Эгерде $a = 3$ жана $b = 4$ болсо, $c = ?$',
      questionType: QuestionType.MAT2,
      points: 2,
      options: {
        create: [
          { textValue: '$c = 5$', isCorrect: true },
          { textValue: '$c = 6$', isCorrect: false },
          { textValue: '$c = 7$', isCorrect: false },
          { textValue: '$c = 8$', isCorrect: false },
        ],
      },
    },
  });

  // Окшоштуктар жана сүйлөмдөрдү толуктоо
  await prisma.question.create({
    data: {
      questionText: 'Сүйлөмдү толуктоңуз: Китеп ______ окуйм.',
      questionType: QuestionType.ANALOGY,
      points: 1,
      options: {
        create: [
          { textValue: 'окуп жатам', isCorrect: true },
          { textValue: 'окуган', isCorrect: false },
          { textValue: 'окубай', isCorrect: false },
          { textValue: 'окууну', isCorrect: false },
        ],
      },
    },
  });

  // Кыргыз тили
  await prisma.question.create({
    data: {
      questionText: 'Туура жазылышты тандаңыз:',
      questionType: QuestionType.GRAMMAR,
      points: 1,
      options: {
        create: [
          { textValue: 'китепкана', isCorrect: true },
          { textValue: 'китебкана', isCorrect: false },
          { textValue: 'кытепкана', isCorrect: false },
          { textValue: 'кытебкана', isCorrect: false },
        ],
      },
    },
  });

  // Окуп жана түшүнүү
  const readingText = await prisma.readingText.create({
    data: {
      text: 'Кыргызстан - Борбордук Азияда жайгашкан өлкө. Анын жери таулуу. Эң бийик чокусу Победа чокусу - 7439 метр. Кыргызстандын борбору Бишкек шаары.',
    },
  });

  await prisma.question.create({
    data: {
      questionText: 'Кыргызстандын эң бийик чокусу кандай?',
      questionType: QuestionType.READING_COMPREHENSION,
      points: 1,
      readingTextId: readingText.id,
      options: {
        create: [
          { textValue: 'Победа чокусу', isCorrect: true },
          { textValue: 'Хан-Теңири', isCorrect: false },
          { textValue: 'Ленин чокусу', isCorrect: false },
          { textValue: 'Эверест', isCorrect: false },
        ],
      },
    },
  });

  await prisma.question.create({
    data: {
      questionText: 'Кыргызстандын борбору кайсы шаар?',
      questionType: QuestionType.READING_COMPREHENSION,
      points: 1,
      readingTextId: readingText.id,
      options: {
        create: [
          { textValue: 'Бишкек', isCorrect: true },
          { textValue: 'Ош', isCorrect: false },
          { textValue: 'Жалал-Абад', isCorrect: false },
          { textValue: 'Каракол', isCorrect: false },
        ],
      },
    },
  });

  console.log('✅ Questions seeded successfully!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
