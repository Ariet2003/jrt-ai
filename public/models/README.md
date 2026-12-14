# 3D-модели

## agent-xbot.glb

Человекоподобная модель X Bot со стандартным скелетом Mixamo и анимациями
(idle, agree, headShake, walk, run и другими). Используется для учеников-агентов.

- Источник: Mixamo (Adobe), https://www.mixamo.com; файл взят из примеров three.js,
  `examples/models/gltf/Xbot.glb`
- Условия: персонажи и анимации Mixamo можно бесплатно использовать в своих проектах,
  в том числе коммерческих, но нельзя распространять или продавать отдельно как файлы
  моделей (условия Adobe для Mixamo)

Файл используется без изменений. Цвета, поза сидя и движения рук задаются в коде
(`app/components/classroom/avatarModel.ts`).

## robot-expressive.glb

Робот RobotExpressive с анимациями (Idle, Walking, Sitting, Yes, No, Wave, ThumbsUp и другими).

- Автор модели: Tomás Laulhé (Quaternius), https://quaternius.com
- Изменения: Don McCurdy (три мимических morph-таргета, конвертация FBX2GLTF, чистка материалов)
- Источник: примеры three.js, `examples/models/gltf/RobotExpressive/`
- Лицензия: CC0 1.0 (общественное достояние), https://creativecommons.org/publicdomain/zero/1.0/

Файл используется без изменений. Цвета, пропорции головы и позы задаются в коде
(`app/components/classroom/robotModel.ts`).
