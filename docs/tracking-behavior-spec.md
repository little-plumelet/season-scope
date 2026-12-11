# Tracking behavior specification

Статус: approved v1.2
Дата: 11 декабря 2026 года

## 1. Цель

Расширение помогает пользователю следить за премьерой следующего сезона
выбранного сериала.

Этот документ описывает:

- лимит одновременно отслеживаемых сериалов;
- поведение кнопки добавления сериала в отслеживание;
- переход со страницы `Tracked` на индивидуальную страницу сериала;
- обязательные проверки и пограничные случаи.

В интерфейсе и коде используется термин **show / сериал**, а не «фильм», потому
что текущий продукт работает с сериалами и сезонами.

## 2. Основные определения

- **Tracked show** — сериал, для которого в локальном хранилище существует
  активная запись Radar.
- **Лимит** — не более пяти активных Radar-записей одновременно.
- **Идентичность сериала** — уникальный идентификатор
  `tvmaze:<providerId>`. Название сериала не используется для определения
  дублей.
- **Индивидуальная страница сериала** — существующий маршрут
  `/show/:providerId`.

## 3. Лимит: не более пяти сериалов

### 3.1. Основное правило

Пользователь может одновременно отслеживать от нуля до пяти сериалов.
Добавление шестого сериала запрещено.

В лимит входят только активные Radar-записи из `radarStateV1`. Записи старой
миграции, ожидающие ручной проверки, не занимают место, пока не стали
полноценными Radar-записями.

### 3.2. Поведение интерфейса

Если уже отслеживается пять сериалов и открыта страница другого сериала:

- кнопка `Track show` видна, но заблокирована;
- рядом с кнопкой показывается пояснение:
  `You can track up to 5 shows. Remove one from Tracked to add another.`;
- нажатие, клавиатурная активация и повторная отправка команды недоступны.

После удаления одного сериала на странице `Tracked` снова можно добавить
другой сериал.

**Подтвержденное решение:** при достижении лимита текст кнопки не меняется на
`Limit reached`. Кнопка сохраняет подпись `Track show`, а причина
блокировки объясняется отдельным текстом рядом с ней.

### 3.3. Обязательная защита данных

Лимит проверяется в двух местах:

1. В SPA-интерфейсе — для немедленной и понятной обратной связи.
2. В background-команде `ADD_RADAR` — как окончательная проверка перед записью.

Если команда добавления пришла при уже заполненном лимите, background не
изменяет хранилище и возвращает отдельный результат `LIMIT_REACHED` с понятным
сообщением. Это защищает от устаревшего состояния SPA и почти одновременных
действий в нескольких окнах.

Проверка наличия дубля выполняется **до** проверки лимита. Повторная команда
для уже отслеживаемого сериала не считается попыткой добавить шестой сериал и
не создает новую запись.

## 4. Сериал уже отслеживается

### 4.1. Основное правило

Если `tvmaze:<providerId>` уже существует в локальном хранилище:

- кнопка добавления заблокирована;
- текст кнопки: `Already tracked`;
- повторная запись не создается;
- существующая Radar-запись не перезаписывается и не сбрасывается новым
  discovery snapshot.

Состояние `Already tracked` должно быть правильным сразу после открытия
индивидуальной страницы, а не только после нажатия кнопки в текущей сессии.

### 4.2. Состояние после успешного добавления

После успешной команды `ADD_RADAR` кнопка немедленно переходит в состояние:

- текст: `Tracking started`;
- `disabled: true`;
- отдельный success-текст не показывается, поскольку сама кнопка подтверждает
  результат.

При повторном открытии страницы сохраненная запись уже загружена из локального
хранилища, поэтому кнопка показывает `Already tracked` и остается
заблокированной.

### 4.3. Приоритет состояний кнопки

Состояния применяются в следующем порядке:

| Приоритет | Условие                                        | Кнопка / результат                               |
| --------- | ---------------------------------------------- | ------------------------------------------------ |
| 1         | Сериал завершен и будущего сезона нет          | Кнопка не показывается                           |
| 2         | Добавление только что завершилось успешно      | `Tracking started`, заблокирована                |
| 3         | Сериал уже отслеживается при открытии страницы | `Already tracked`, заблокирована                 |
| 4         | Идет запрос добавления                         | `Saving…`, заблокирована                         |
| 5         | Достигнут лимит 5, сериал еще не отслеживается | `Track show`, заблокирована + пояснение о лимите |
| 6         | Сериал доступен для отслеживания               | `Track show`, активна                            |

Если сериал уже отслеживается и одновременно достигнут общий лимит, интерфейс
показывает `Already tracked`, потому что это наиболее точное объяснение для
конкретного сериала.

## 5. Кликабельные карточки на странице `Tracked`

### 5.1. Основное правило

Карточка каждого сериала на странице `Tracked` ведет на:

```text
/show/:providerId
```

Например, карточка сериала с TVmaze ID `44933` ведет на `/show/44933`.

### 5.2. Область клика

Кликабельная область включает:

- постер;
- название сериала;
- текущий статус отслеживания.

Кнопка `Remove` остается отдельным действием и не должна открывать страницу
сериала. Нажатие на `Remove` выполняет только удаление.

### 5.3. Доступность

- Переход реализуется настоящей ссылкой, а не `onClick` на контейнере.
- Ссылка доступна с клавиатуры и имеет заметное состояние фокуса.
- У карточки нет вложенной ссылки вокруг кнопки `Remove`, чтобы избежать
  невалидной разметки и конфликтов действий.
- Название ссылки понятно скринридеру, например: `Open Severance details`.

### 5.4. Возврат назад

На индивидуальной странице, открытой из `Tracked`, пользователь должен иметь
понятный путь назад.

**Подтвержденное решение:** если страница была открыта из списка
отслеживаемых сериалов, показывается ссылка `Back to Tracked`. При открытии
сериала из поиска сохраняется ссылка `Back to search`.

## 6. Состояния и пользовательские сценарии

### Сценарий A: добавление первого–пятого сериала

1. Пользователь открывает индивидуальную страницу неотслеживаемого сериала.
2. Кнопка `Track show` активна.
3. Пользователь нажимает кнопку.
4. Background проверяет отсутствие дубля и наличие свободного места.
5. Radar сохраняется.
6. Кнопка меняется на `Tracking started` и блокируется.
7. При повторном открытии страницы кнопка показывает `Already tracked`.

### Сценарий B: попытка добавить шестой сериал

1. В хранилище уже пять Radar-записей.
2. Пользователь открывает другой сериал.
3. Кнопка `Track show` заблокирована.
4. Интерфейс объясняет лимит и предлагает удалить один сериал на странице
   `Tracked`.
5. Хранилище не меняется.

### Сценарий C: открытие уже отслеживаемого сериала

1. Пользователь открывает сериал из поиска или со страницы `Tracked`.
2. SPA проверяет Radar по `tvmaze:<providerId>`.
3. Кнопка сразу показывает `Already tracked` и заблокирована.

### Сценарий D: переход из `Tracked`

1. Пользователь нажимает на постер, название или статус сериала.
2. Открывается `/show/:providerId`.
3. На странице сериала кнопка показывает `Already tracked`.
4. Нажатие `Remove` в карточке не вызывает переход.

### Сценарий E: освобождение места

1. Пользователь удаляет один из пяти сериалов.
2. Количество Radar-записей становится равным четырем.
3. Для любого неотслеживаемого допустимого сериала кнопка добавления снова
   активна.

## 7. Ошибки и синхронизация

- До завершения чтения локального хранилища кнопка не должна кратковременно
  выглядеть активной. Допустимо показывать disabled/loading-состояние.
- Если чтение хранилища завершилось ошибкой, добавление блокируется и
  показывается сообщение об ошибке; нельзя предполагать, что места достаточно.
- Если UI считал четыре сериала, но background уже видит пять, результат
  `LIMIT_REACHED` переводит кнопку в заблокированное состояние и показывает
  пояснение о лимите.
- Если UI не видел дубль, но background уже имеет этот Radar, результат должен
  быть идемпотентным: существующая запись сохраняется без изменений, а UI
  переходит в `Already tracked`.

## 8. Критерии приемки

- Нельзя сохранить более пяти Radar-записей через `ADD_RADAR`, включая
  параллельные команды.
- При пяти записях кнопка для другого сериала заблокирована и объясняет лимит.
- После удаления одной записи кнопка для другого сериала снова становится
  доступной.
- Для уже отслеживаемого сериала при любом количестве записей отображается
  `Already tracked`.
- Повторное добавление не изменяет существующую Radar-запись и не создает дубль.
- Постер, название и статус каждой обычной Radar-карточки открывают правильный
  `/show/:providerId`.
- `Remove` удаляет Radar и не выполняет переход.
- Переход по карточке работает мышью и клавиатурой.
- После перехода из `Tracked` индивидуальная страница показывает
  `Already tracked`.

## 9. Не входит в эту версию

- платное увеличение лимита;
- аккаунты и синхронизация лимита между устройствами;
- автоматическое удаление старых или архивных Radar-записей;
- отслеживание фильмов;

## 10. Подтвержденные текстовые решения

- Активная кнопка показывает `Track show`.
- При достижении лимита подпись кнопки не меняется; причина блокировки
  показывается отдельным текстом.
- При переходе из `Tracked` индивидуальная страница показывает
  `Back to Tracked`; при переходе из поиска — `Back to search`.

## 11. Season discovery and pinned targets

- Discovery uses normalized TVmaze season records. It selects the highest
  positive future or TBA season number above the highest season that has
  started on or before the user's local calendar date. A future exact date gives `DATE_FOUND`, and
  a listed season with no exact date gives `SEASON_LISTED_DATE_TBA`.
  Partial dates stay unknown and discovery uses no episode fallback.
- With no candidate, discovery returns `WAITING_FOR_SEASON` for ongoing or
  unknown shows and `ARCHIVED` for shows whose normalized status is ended or
  canceled. Keep TVmaze response types inside the adapter. Domain functions
  receive the calendar date explicitly.
- A Radar pins the selected season number. A Radar waiting without a target
  pins the highest candidate it discovers. A TBA candidate pins silently. An
  exact date discovered after initialization creates a `DATE_FOUND` event.
  Creating or migrating a Radar establishes a silent baseline.
- Refreshes use the pinned season. A successful check on its exact premiere
  date yields `PREMIERED` and keeps that target for the local day. On the next
  successful day the Radar saves it as the last started season and immediately
  watches for the highest listed later season. The show stays in Tracked until
  the user removes it.
- V4 keeps the last started season separately from one active target. With no
  listed target it shows `Watching for Season N`; TBA and exact dates use the
  actual listed season number. A premiere first observed between checks creates
  one `DATE_FOUND` event when it occurred on or after the previous successful
  local check date. If several seasons were missed, only the highest season can
  produce the event.
- An ended show without a target enters `PAUSED` and is checked every 30 days.
  Manual refresh checks it immediately. A later season resumes normal checks.
  V3 records remain readable and migrate to V4 on their first trustworthy
  provider refresh.
- A provider error preserves the last valid snapshot. An empty season list
  preserves a previously known target and shows a provider-data warning.
  When a non-empty list loses the pinned target, the Radar keeps its season
  number and shows the warning. A different listed candidate triggers review.
- After baseline, finding, changing, and withdrawing an exact date on the
  pinned target are the event-producing transitions. Unchanged dates, provider
  errors, metadata changes, later episodes, lifecycle changes alone, and
  season replacement requiring review are silent.
- The background worker serializes checks and commands and writes the Radar
  snapshot and its event together to `radarStateV1`. The badge counts distinct
  shows with unread events. Each event ID includes the Radar ID and revision,
  and acknowledgement applies to the exact IDs shown. A badge API failure
  leaves the persisted event available in Updates.

The full-page SPA supports keyboard and touch at widths starting at 320 CSS
px.

## 12. Season timing in cards

The informational status of a started season is derived from its exact
`premiereDate`, `endDate`, and the user's local calendar date. A show's
provider-level `status === running` is not sufficient evidence that a season
is currently airing.

When `endDate` is unknown, cards say that the season `premiered on` its exact
date rather than claiming it `is airing now`. An all-at-once season whose
premiere and end dates are equal premieres today on that date and is ended on
the following day. These timing labels are informational only: they do not
change the persisted Radar lifecycle or create Radar update events.

## 13. Updates and toolbar badge

- A newly supplied exact date creates `DATE_FOUND` after a silent baseline,
  including when the date has already passed. Updates uses **PREMIERE DATE
  ADDED** for a past date and **PREMIERES TODAY** for today's date.
- The toolbar badge displays the number of distinct tracked shows with unread
  events. It is blank at zero, shows `9+` above nine, highlights for one
  second after a new event, and restores from storage when Chrome starts.
- The toolbar action opens **Updates** when unread events exist. Otherwise it
  focuses the existing seasonScope route or opens **Search** in a new tab.
  **New update** in Tracked focuses the relevant Updates card without
  acknowledging it.
- **Mark as seen**, **Mark all as seen**, and opening show details from an
  Updates card acknowledge only the event IDs shown. Opening Updates,
  rendering cards, and scrolling preserve unread events. Updates groups
  unread events by show and orders groups by the newest event.
- Storage retains all unread events and the 20 newest seen events. Removing
  a Radar removes its events and updates the badge. When storage is corrupt,
  **Try again** reads it again and preserves saved data. **Reset local Radar
  data** clears `radarStateV1` on click after an inline warning that tracked
  shows and update history will be deleted.
