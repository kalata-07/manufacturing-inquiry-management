# Архитектура на Manufacturing Inquiry Management

## 1. Общ архитектурен изглед

```mermaid
flowchart LR
    subgraph Users["Крайни потребители"]
        Customer["Клиент"]
        Sales["Търговец"]
        RD["R&D / технолог"]
        Procurement["Снабдяване"]
        Engineering["Инженер"]
        Production["Ръководител производство"]
        Admin["Администратор"]
    end

    subgraph Browser["Клиентски слой"]
        UI["Уеб интерфейс<br/>HTML, CSS, JavaScript"]
    end

    subgraph Demo["Node.js приложение"]
        Router["HTTP маршрутизатор"]
        Auth["Сесии, JWT/CSRF,<br/>удостоверяване и роли"]
        CustomerAPI["Клиентски API"]
        WorkspaceAPI["Работни карти и API по роли"]
        FileService["Файлово качване"]
        Rules["Бизнес правила и калкулации"]
    end

    subgraph Storage["Локално съхранение"]
        SQLite[("SQLite<br/>users, sessions, inquiries")]
        Uploads[("Demo/data/uploads")]
    end

    subgraph Prototype["Прототип и демонстрационни данни"]
        Conception["Conception<br/>правила и seed данни"]
    end

    Customer -->|"заявка и follow-up линк"| UI
    Sales --> UI
    RD --> UI
    Procurement --> UI
    Engineering --> UI
    Production --> UI
    Admin --> UI

    UI -->|"HTTPS/HTTP<br/>формуляри и JSON API"| Router
    Router --> Auth
    Router --> CustomerAPI
    Router --> WorkspaceAPI
    Router --> FileService

    Auth -->|"сесия и права"| SQLite
    CustomerAPI --> Rules
    WorkspaceAPI --> Rules
    FileService --> Uploads
    Rules --> SQLite
    Conception --> Rules
    Conception -.->|"примерни данни"| SQLite
```

## 2. Поток на производственото запитване

```mermaid
sequenceDiagram
    actor Client as Клиент
    participant UI as Уеб интерфейс
    participant API as Node.js API
    participant Auth as Сесии и роли
    participant DB as SQLite
    participant Sales as Търговец
    participant RD as R&D
    participant Proc as Снабдяване
    participant Eng as Инженер

    Client->>UI: Попълва заявка и качва чертеж
    UI->>API: POST клиентско запитване
    API->>Auth: Проверка на клиентския/публичния поток
    API->>DB: Запис на заявката и файловете
    API-->>Client: Следващ линк за допълване

    Sales->>UI: Преглежда заявката
    UI->>API: Решение: приемане / уточнение / отказ
    API->>Auth: Проверка на ролята и CSRF токена
    API->>DB: Запис на решение и работни задачи

    RD->>UI: Потвърждава маршрут и заготовка
    UI->>API: Обновяване на R&D задачата
    API->>DB: Запис на маршрут

    Proc->>UI: Въвежда доставчик, срок и цени
    UI->>API: Обновяване на снабдяването
    API->>DB: Запис на цените и услугите

    Eng->>UI: Въвежда модел, времена и калкулация
    UI->>API: Обновяване на инженерната задача
    API->>Auth: Проверка на достъпа до запитването
    API->>DB: Запис на инженерните данни

    Sales->>UI: Изпраща/отбелязва оферта
    UI->>API: POST оферта
    API->>DB: Запис на офертата и статуса
    API-->>Sales: Потвърждение
```

## 3. Контрол на достъпа

| Роля | Достъпни данни и действия |
|---|---|
| Клиент | Създаване на заявка, допълване чрез таен follow-up линк |
| Търговец | Всички запитвания, решение, оферта, клиентски контакт |
| R&D | Маршрут, заготовка и релевантните геометрични данни |
| Снабдяване | Материал, доставчик, срок, цени и външни услуги |
| Инженер | Маршрут, заготовка, модели, времена и калкулация |
| Производство | Натоварване по машини и групи производство |
| Администратор | Управление на потребителски профили |

Правата се проверяват както при зареждане на работната карта, така и при промяна на отделна задача или изпращане на оферта.
