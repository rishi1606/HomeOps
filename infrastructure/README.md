# HomeOps Infrastructure (Phase 1)

This folder contains infrastructure definitions and environment notes for HomeOps local services.

## Services (docker-compose.yml)
- **MySQL 8.0**: Relational database (`3306`)
  - Initial database: `homeops_db`
  - User: `homeops_user`
  - Default root password: `rootpassword`
- **Redis 7 (Alpine)**: Cache & job queue (`6379`)
- **Qdrant**: Vector database for future RAG / embeddings (`6333` HTTP, `6334` gRPC)

## Usage
Start local infrastructure services:
```powershell
docker-compose up -d
```

Check service status:
```powershell
docker-compose ps
```

Stop services:
```powershell
docker-compose down
```
