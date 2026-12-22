output "ecr_repository_url" {
  description = "ECR image repository URL for CI/CD pushes."
  value       = aws_ecr_repository.app.repository_url
}

output "snapshot_bucket_name" {
  description = "Encrypted S3 bucket storing crawled SWE index snapshots."
  value       = aws_s3_bucket.index_snapshots.bucket
}

output "workload_iam_role_arn" {
  description = "Least-privilege IAM role ARN for API and crawler pods."
  value       = aws_iam_role.workload.arn
}

output "helm_release_status" {
  description = "Deployed Helm release status."
  value       = helm_release.opportunity_radar.status
}
