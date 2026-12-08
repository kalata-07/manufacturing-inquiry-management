# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- Customers submit manufacturing inquiries and may provide missing information through a follow-up link.
- Sales representatives review inquiries, decide whether to accept, clarify, extend, or reject them, and prepare customer responses.
- R&D / technologists define the manufacturing route and confirm the blank.
- Engineers prepare models, operation times, and cost calculations.
- Procurement researches material suppliers, prices, lead times, and outsourced operations.
- Production managers maintain estimated capacity by machine group.
- Administrators configure users and application settings.

Internal users require authenticated, role-limited access. Each role should see only the inquiry information needed for its work. The customer authentication model beyond inquiry follow-up links is undecided.

## Product Purpose

Manage manufacturing inquiries from initial submission through technical review, departmental research, costing, and sales quotation, reducing avoidable clarification and coordination delays.

## Positioning

A shared inquiry workflow connects sales, R&D, engineering, procurement, and production capacity around one manufacturing request while retaining human control of acceptance, technical decisions, and quotations.

## Operating Context

The initial workflow handles shaft inquiries. Customers provide drawings, specifications, quantities, and deadlines. Sales reviews completeness and complexity, then accepted inquiries create coordinated work for R&D, engineering, and procurement. Engineering depends on the R&D route; procurement can research material in parallel. Sales reviews the completed estimate and communicates with the customer.

## Capabilities and Constraints

- The existing `Conception` prototype documents validation, blank sizing, complexity and priority scoring, capacity levels, progress weights, cost calculations, status transitions, and inter-department dependencies.
- `Demo` is a locally runnable demonstration with authenticated internal accounts and server-enforced role authorization. Its sample accounts and data are for demonstration, not production use.
- Preserve the established inquiry rules and use the uploaded `Design` screenshots as references for the customer-facing form.
- The customer form remains a separate intake surface; authenticated staff use the internal application.
- Production deployment, live email, external file storage, integrations, and a production identity provider are not established.
- Sensitive customer and technical information must not be exposed across roles or written to public client-side storage.

## Brand Commitments

Use the existing Bulgarian-first terminology and recognizable technical-document language from `Conception`: Sofia Sans typography, precise drafting-like lines, restrained blue actions, and clear status colors. The user asked to use the supplied form designs as references for the customer intake experience.

## Evidence on Hand

- `README.md`: product scope, roles, workflow, and principles.
- `Conception/docs/prototype.md`: detailed inquiry rules, status and calculation behavior, and department dependencies.
- `Conception/`: existing runnable prototype, sample inquiries, and visual system.
- `Design/forms tameplate/`: user-supplied form-template screenshots.
- `Demo/`: destination for the new application.

The companies, people, and prices in the existing prototype are synthetic examples.

## Product Principles

- Collect only the details needed to evaluate and quote a manufacturing inquiry.
- Keep each department's responsibilities and required inputs explicit.
- Preserve a shared, traceable inquiry history without exposing unrelated departmental data.
- Keep technical, acceptance, and quotation decisions under human control.
