# Run HireGuard locally

Use Windows PowerShell with **Python 3.12**, **Node.js 22 with npm**, and **Docker Desktop** running in Linux-container mode. The first setup downloads the dependencies and model.

1. Extract the ZIP. Open PowerShell in **Project Source Code**, the folder containing backend and frontend. In a repository checkout, use the repository root instead.
2. Start the databases and API. Leave this terminal open.

   ~~~powershell
   powershell -ExecutionPolicy Bypass -File .\Start-Backend.ps1
   ~~~

3. Open a second terminal in the same source folder and start the website.

   ~~~powershell
   cd frontend
   npm.cmd ci
   npm.cmd run dev -- --hostname 127.0.0.1 --port 3000
   ~~~

4. Open **http://127.0.0.1:3000/login**. Sign in as Ali and ask the assistant **“Check my leave balance.”** A successful request shows an ALLOW decision and the balance.

| Demo user | Email | Password |
|---|---|---|
| Ali or Sara (employee) | ali@nexaworks.com or sara@nexaworks.com | EmployeePassword123! |
| HR | hr@nexaworks.com | HrPassword123! |
| Admin | admin@nexaworks.com | AdminPassword123! |

**Policy search.** As HR, upload the sample PDF from backend/app/data on the Policies page, choose the allowed roles, and wait for indexing to complete.

**Optional live LLM.** Add your own GROQ_API_KEY to backend/.env and restart the API. The built-in planner works without a key. API docs are at http://127.0.0.1:8000/docs.

**Restart.** Run the same backend script and frontend dev command. npm ci is only needed after installation or a dependency change. To stop, press Ctrl+C in both terminals and run docker stop hireguard-mongo hireguard-qdrant. If the project is already running on ports 3000 and 8000, use its existing terminals or stop them before starting another copy.
