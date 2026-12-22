# Cloud-Native Deployment Stack (Docker + Kubernetes + Helm + Terraform)

This repository includes a complete, zero-external-dependency reference deployment for **Opportunity Radar**:

```text
Terraform (infra/)
  ├── AWS ECR repository + lifecycle policy (keeps last 10 images)
  ├── AWS S3 snapshot bucket (private, AES-256 encrypted, TTL lifecycle)
  ├── Least-privilege IAM workload role
  └── helm_release ──▶ Helm Chart (charts/opportunity-radar/)
                         ├── Deployment (non-root, readOnlyRootFilesystem, /healthz + /readyz, SIGTERM drain)
                         ├── Service (ClusterIP :80 -> :8080)
                         ├── HorizontalPodAutoscaler (CPU autoscaling)
                         ├── Ingress (optional TLS)
                         ├── PersistentVolumeClaim (optional shared index volume)
                         └── CronJob (runs `node crawl.mjs` on schedule, concurrencyPolicy: Forbid)
```

## Local $0 Test Loop

### 1. Run API & tests with Node 22 (no Docker required)
```bash
npm test
npm start
# curl http://localhost:8080/healthz
# curl http://localhost:8080/readyz
# curl "http://localhost:8080/api/jobs?q=rust&remote=true&limit=10"
# curl http://localhost:8080/metrics
```

### 2. Run in Docker
```bash
docker build -t opportunity-radar-index:1.0.0 .
docker run --rm -p 8080:8080 opportunity-radar-index:1.0.0
```

### 3. Deploy to a local Kubernetes cluster (`kind`, $0)
```bash
kind create cluster --name radar
kind load docker-image opportunity-radar-index:1.0.0 --name radar
helm upgrade --install radar ./charts/opportunity-radar \
  --namespace opportunity-radar --create-namespace \
  --set image.repository=opportunity-radar-index \
  --set image.tag=1.0.0 \
  --set image.pullPolicy=IfNotPresent
kubectl -n opportunity-radar port-forward svc/radar-opportunity-radar 8080:80
```

### 4. Provision cloud infra + deploy Helm chart via Terraform
```bash
cd infra
terraform init
terraform plan -var-file=envs/dev.tfvars
terraform apply -var-file=envs/dev.tfvars
# Tear down everything when done:
terraform destroy -var-file=envs/dev.tfvars
```
