# Cloak and HireGuard AI

Cloak enforces role and resource permissions when an HR assistant calls a tool. HireGuard provides the employee, HR and administrator workflows used to demonstrate those controls.

- [Run the application](docs/RUN.md)
- [Project architecture](docs/ARCHITECTURE.md)
- [Security findings, tests and performance](docs/SECURITY-ANALYSIS.md)

The backend is a FastAPI service. The frontend is a Next.js application. MongoDB stores HR records and Qdrant stores searchable policy excerpts.
