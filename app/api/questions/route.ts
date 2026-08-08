import { NextRequest, NextResponse } from 'next/server';
import { QuestionType } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { checkDatabaseUrl } from './check-env';

// Важно: используем Node.js runtime для поддержки pg
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  // Проверяем переменную окружения сразу
  const envCheck = checkDatabaseUrl();
  if (!envCheck.ok) {
    return NextResponse.json(
      { 
        error: 'Database configuration error',
        details: envCheck.message
      },
      { status: 500 }
    );
  }

  try {
    const searchParams = request.nextUrl.searchParams;
    const type = searchParams.get('type');

    console.log('Received request for type:', type);

    if (!type) {
      return NextResponse.json(
        { error: 'Question type is required' },
        { status: 400 }
      );
    }

    // Преобразуем название предмета в QuestionType
    const questionTypeMap: Record<string, QuestionType> = {
      'Математика 1': 'MAT1',
      'Математика 2': 'MAT2',
      'Окшоштуктар жана сүйлөмдөрдү толуктоо': 'ANALOGY',
      'Окуп жана түшүнүү': 'READING_COMPREHENSION',
      'Кыргыз тилинин практикалык грамматикасы': 'GRAMMAR',
    };

    const questionType = questionTypeMap[type];

    console.log('Mapped to question type:', questionType);

    if (!questionType) {
      return NextResponse.json(
        { error: 'Invalid question type', receivedType: type },
        { status: 400 }
      );
    }

    // Получаем вопросы из БД с вариантами ответов
    console.log('Fetching questions from database...');
    const questions = await prisma.question.findMany({
      where: {
        questionType: questionType,
      },
      include: {
        options: true,
        readingText: true,
      },
      orderBy: {
        id: 'asc',
      },
    });

    console.log('Found questions:', questions.length);

    return NextResponse.json(questions);
  } catch (error) {
    console.error('Error fetching questions:', error);
    return NextResponse.json(
      { 
        error: 'Failed to fetch questions',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
