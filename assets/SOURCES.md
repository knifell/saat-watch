# Источники ассетов

## 1. Модель: Pocket Watch (карманные часы) — `pocket_watch_2k.glb` (5,5 МБ)

- Страница: https://polyhaven.com/a/pocket_watch
- Скачано: glTF 2k с Poly Haven (API: https://api.polyhaven.com/files/pocket_watch),
  `https://dl.polyhaven.org/file/ph-assets/Models/gltf/2k/pocket_watch/pocket_watch_2k.gltf` + .bin + 4 текстуры (md5 проверены).
- Автор: **PierreB3D** (Poly Haven)
- Лицензия: **CC0 1.0** (общественное достояние) — подпись не обязательна, можно публиковать и менять.
  https://polyhaven.com/license
- Что изменено мной:
  1. `.gltf + .bin + jpg` упакованы в один `.glb` (без изменения геометрии и материалов).
  2. С циферблата убрана надпись «Lorex» (совпадает с названием реальной фирмы): закрашена фоном циферблата
     в diffuse-, normal- и ARM-текстурах. Текстуры перекодированы в JPEG quality 97.
- Подпись по желанию: «3D-модель: Pocket Watch by PierreB3D, Poly Haven (CC0)».

## 2. HDRI: Studio Small 09 — `studio_small_09_2k.hdr` (6,0 МБ, 2048×1024, Radiance .hdr)

- Страница: https://polyhaven.com/a/studio_small_09
- Файл: https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/studio_small_09_2k.hdr
- Автор: **Sergej Majboroda** (Poly Haven)
- Лицензия: **CC0 1.0** — подпись не обязательна.
- Подпись по желанию: «HDRI: Studio Small 09 by Sergej Majboroda, Poly Haven (CC0)».

## Данные модели (для кода)

- Ось вверх: **+Y** (кольцо сверху). «Лицо» (циферблат и стрелки) смотрит в **+Z**, гравированная крышка — в −Z.
- Единицы: метры (реальный размер). Габариты: X 57,6 мм (−0,0288…0,0288), Y 75,6 мм (−0,0290…0,0466),
  Z 15,6 мм (−0,0078…0,0078). Начало координат = центр циферблата (ось стрелок), не центр рамки по Y.
- Узлы (все на верхнем уровне сцены, без иерархии):
  - `pocket_watch_frame` — корпус; 2 примитива: металл (`pocket_watch`) + стекло (`pocket_watch_glass`).
    В three.js это группа с мешами `BézierCircle005` (металл) и `BézierCircle005_1` (стекло).
  - `pocket_watch_ring` — кольцо-ушко (позиция 0, 0.0362, 0).
  - `pocket_watch_button` — заводная кнопка сбоку.
  - `pocket_watch_hand_hours` — часовая стрелка (z = 0.0043).
  - `pocket_watch_hand_minutes` — минутная (z = 0.0011, сама геометрия на z≈0.0035).
  - `pocket_watch_hand_secondes` — секундная (z = 0.0048).
  - Все стрелки: точка вращения в (0,0), крутить вокруг локальной оси Z
    (по часовой стрелке, если смотреть спереди, = отрицательный rotation.z). Анимаций и скелета в файле нет.
- Материалы:
  - `pocket_watch` — PBR metal/rough: baseColor + ARM (metallicRoughness, AO в R-канале той же текстуры, но не подключена как occlusion) + normal.
  - `pocket_watch_glass` — alphaMode BLEND, baseColorFactor (1,1,1,0.3), roughness-текстура, `KHR_materials_transmission`.
- Расширения: `KHR_materials_transmission` (three.js GLTFLoader поддерживает).

## Оптимизация (сайт)
- watch-2k.glb (1,5 МБ) и watch-1k.glb (0,7 МБ): текстуры пересжаты в JPEG, карта шероховатости стекла убрана, на циферблате убраны серые разводы, с корпуса частично убрана тёмная грязь. Геометрия без изменений.
