locals {
  name_prefix = "${var.project_name}-${var.environment}"
}

# 1. Container Registry (ECR) with automated image retention
resource "aws_ecr_repository" "app" {
  name                 = local.name_prefix
  image_tag_mutability = "IMMUTABLE"

  image_scanning_configuration {
    scan_on_push = true
  }
}

resource "aws_ecr_lifecycle_policy" "app" {
  repository = aws_ecr_repository.app.name

  policy = jsonencode({
    rules = [
      {
        rulePriority = 1
        description  = "Keep last 10 images to cap registry storage costs"
        selection = {
          tagStatus   = "any"
          countType   = "imageCountMoreThan"
          countNumber = 10
        }
        action = {
          type = "expire"
        }
      }
    ]
  })
}

# 2. Private, encrypted S3 bucket for crawled job-index snapshots
resource "aws_s3_bucket" "index_snapshots" {
  bucket_prefix = "${local.name_prefix}-snapshots-"
  force_destroy = var.environment != "prod"
}

resource "aws_s3_bucket_public_access_block" "index_snapshots" {
  bucket = aws_s3_bucket.index_snapshots.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_server_side_encryption_configuration" "index_snapshots" {
  bucket = aws_s3_bucket.index_snapshots.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "index_snapshots" {
  bucket = aws_s3_bucket.index_snapshots.id

  rule {
    id     = "expire-old-snapshots"
    status = "Enabled"

    filter {}

    expiration {
      days = var.environment == "prod" ? 30 : 7
    }
  }
}

# 3. Least-privilege IAM role scoped strictly to this snapshot bucket
resource "aws_iam_role" "workload" {
  name = "${local.name_prefix}-workload-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = "sts:AssumeRole"
        Principal = {
          Service = "eks.amazonaws.com"
        }
      }
    ]
  })
}

resource "aws_iam_role_policy" "snapshot_access" {
  name = "${local.name_prefix}-snapshot-s3-access"
  role = aws_iam_role.workload.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = [
          "s3:GetObject",
          "s3:PutObject",
          "s3:ListBucket"
        ]
        Resource = [
          aws_s3_bucket.index_snapshots.arn,
          "${aws_s3_bucket.index_snapshots.arn}/*"
        ]
      }
    ]
  })
}

# 4. Kubernetes namespace + Helm release wired to Terraform outputs
resource "kubernetes_namespace" "app" {
  metadata {
    name = var.namespace
    labels = {
      environment = var.environment
      managed-by  = "terraform"
    }
  }
}

resource "helm_release" "opportunity_radar" {
  name            = local.name_prefix
  namespace       = kubernetes_namespace.app.metadata[0].name
  chart           = "${path.module}/../charts/opportunity-radar"
  atomic          = true
  cleanup_on_fail = true
  timeout         = 180

  set {
    name  = "image.repository"
    value = aws_ecr_repository.app.repository_url
  }

  set {
    name  = "image.tag"
    value = var.image_tag
  }

  set {
    name  = "config.environment"
    value = var.environment
  }

  set {
    name  = "config.indexBucket"
    value = aws_s3_bucket.index_snapshots.bucket
  }

  set {
    name  = "autoscaling.minReplicas"
    value = tostring(var.min_replicas)
  }

  set {
    name  = "autoscaling.maxReplicas"
    value = tostring(var.max_replicas)
  }

  set {
    name  = "crawler.schedule"
    value = var.crawl_schedule
  }
}
