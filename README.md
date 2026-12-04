#  Manufacturing Inquiry Management System
A web-based platform for managing manufacturing inquiries, automating technical data validation, and streamlining collaboration between sales, engineering, R&D, and procurement departments.

## Overview

Manufacturing companies frequently receive customer inquiries with incomplete technical specifications, missing documentation, or unclear requirements. This leads to unnecessary communication, delays, and inefficient coordination between departments.

This project aims to solve these problems by providing a centralized system for collecting, validating, managing, and processing manufacturing inquiries.

The application covers the workflow from the initial customer inquiry to the point where all relevant departments have gathered the information required to prepare a quotation.

Each manufacturing company operates its own instance of the application, with a customized customer inquiry form and an internal management dashboard.

## Main Features

### 1. Customer Inquiry Form
- Customizable forms based on the type of manufactured part.
- Collection of customer and contact information.
- Technical specifications and material requirements.
- Quantity, delivery deadlines, and additional requirements.
- Uploading technical drawings, sketches, and reference images.
- Dynamic fields depending on the selected part type.
- Field assistance and completion indicators.
- Option to mark unknown technical specifications.

### 2. Automated Inquiry Validation
- Automatic confirmation of received inquiries.
- Inquiry completeness assessment.
- Identification of missing or conflicting information.
- Material and standard verification.
- Part complexity classification (Low / Medium / High).
- Identification of potentially difficult-to-source materials.
- Initial drawing inspection checklist.

AI-assisted document and drawing analysis is considered a future enhancement.

### 3. Sales Dashboard
- Centralized list of all incoming inquiries.
- Filtering and sorting by status, priority, deadline, and complexity.
- Production capacity overview.
- Inquiry approval and rejection management.
- Predefined customer response templates.
- Inquiry status and progress tracking.

Sales decisions:
- Accept
- Accept with extended deadline
- Request additional information
- Reject
- Request personal contact

### 4. Shared Inquiry Workspace
A centralized workspace where all departments collaborate on the same inquiry.

- Research & Development: technological route and manufacturing operations.
- Engineering: models, operation times, and cost calculations.
- Procurement: suppliers, material availability, delivery times, and prices.
- Sales: quotation review and customer communication.

The system maintains a shared activity history and notifies relevant users when information changes.

### 5. Production Capacity Management
Production managers can define estimated machine-group workloads.

Capacity indicators:
- Green: up to approximately 60%.
- Yellow: 60–85%.
- Red: above 85%.

The system uses these values to assist sales representatives in estimating realistic delivery deadlines.

### 6. Progress Tracking
Each inquiry has a progress indicator based on completed departmental tasks.

Default progress distribution:

| Department / Task | Weight |
|---|---:|
| Sales – Inquiry accepted | 10% |
| R&D – Technological route | 20% |
| Engineering – Model | 15% |
| Engineering – Operation times | 15% |
| Engineering – Cost calculation | 15% |
| Procurement – Supplier and delivery time | 10% |
| Procurement – Material cost | 10% |
| Sales – Quotation sent | 5% |
| **Total** | **100%** |

### 7. Notifications
- New inquiry notifications.
- New task assignments.
- Customer information updates.
- Relevant departmental changes.
- Overdue task reminders.
- Approaching quotation deadlines.
- Daily email summaries.

### 8. Preliminary Price Estimation (Optional)
The application may provide an indicative price range based on company-defined parameters:

- Raw material costs.
- Machine setup and operation times.
- Machine hourly rates.
- Outsourced operations.
- Company profit margin.
- Uncertainty percentage.

In the initial implementation, price estimates must be reviewed and approved by a sales representative before being communicated to customers.

## User Roles

| Role | Responsibilities |
|---|---|
| Customer | Submit inquiries and provide additional information |
| Sales Representative | Review inquiries and manage quotations |
| R&D / Technologist | Research parts and define manufacturing routes |
| Engineer / Cost Estimator | Prepare models, operation times, and calculations |
| Procurement | Find suppliers and calculate material costs |
| Production Manager | Manage production capacity |
| Administrator | Configure application settings and inquiry forms |

## Inquiry Workflow

1. Customer submits an inquiry through the company's website.
2. The application validates the submitted information.
3. The sales representative reviews the inquiry and makes a decision.
4. Upon acceptance, the system creates departmental tasks.
5. R&D defines the technological manufacturing route.
6. Engineering and procurement work on their respective tasks.
7. All departments update the shared inquiry workspace.
8. When progress reaches 100%, sales reviews and sends the quotation.

## Inquiry Statuses

- New
- Under Review
- Awaiting Clarification
- Accepted
- Under Research
- Cost Estimation
- Quotation Sent
- Won
- Lost
- Rejected

## Priority Classification

Inquiries are assigned priorities A, B, or C based on four criteria:

- Estimated order value.
- Probability of winning the order.
- Compatibility with the company's manufacturing capabilities.
- Urgency of the requested delivery.

Sales representatives can manually adjust the calculated priority.

## Project Scope

### Initial Version (MVP)

The first version focuses on the complete incoming inquiry management process:

- Customer inquiry submission.
- Dynamic inquiry forms.
- File attachments.
- Basic automated validation.
- Inquiry management dashboard.
- User roles and permissions.
- Departmental task management.
- Shared inquiry workspace.
- Status and progress tracking.
- Basic notifications.

### Future Enhancements

- AI-assisted technical drawing analysis.
- AI-powered extraction of information from email inquiries.
- Automated material and engineering standard recognition.
- Advanced price estimation.
- Integration with ERP and other business systems through APIs.
- AI-assisted search across historical inquiries.
- Technical drawing and 3D model archive.
- Automated translation of technical documentation.
- Contract management and digital signing.

## Important Design Principles

- Each company operates its own customized application instance.
- Customer information and technical documentation must remain protected.
- The system supports collaboration without replacing existing engineering workflows.
- Final manufacturing and quotation decisions remain under human control.
- The application should be configurable for different manufacturing companies and part types.

## Project Status

**Status:** Planning and initial development.

The project is currently in the requirements analysis and application design stage.

The technology stack, database architecture, and detailed implementation structure will be defined during development.

## License

To be determined.
