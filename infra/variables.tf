variable "project_name" {
  description = "Base name for all Opportunity Radar cloud resources."
  type        = string
  default     = "opportunity-radar"
}

variable "environment" {
  description = "Deployment environment (dev, staging, prod)."
  type        = string
  default     = "dev"

  validation {
    condition     = contains(["dev", "staging", "prod"], var.environment)
    error_message = "environment must be one of: dev, staging, prod."
  }
}

variable "aws_region" {
  description = "AWS region for ECR, S3, and IAM resources."
  type        = string
  default     = "us-west-2"
}

variable "kubeconfig_path" {
  description = "Path to kubeconfig targeting local kind or managed EKS/GKE cluster."
  type        = string
  default     = "~/.kube/config"
}

variable "namespace" {
  description = "Kubernetes namespace for the Helm release."
  type        = string
  default     = "opportunity-radar"
}

variable "image_tag" {
  description = "Immutable container image tag deployed by Helm."
  type        = string
  default     = "1.0.0"
}

variable "min_replicas" {
  description = "Minimum API pod replicas for HorizontalPodAutoscaler."
  type        = number
  default     = 2
}

variable "max_replicas" {
  description = "Maximum API pod replicas for HorizontalPodAutoscaler."
  type        = number
  default     = 6
}

variable "crawl_schedule" {
  description = "Cron schedule for the Kubernetes crawler CronJob."
  type        = string
  default     = "0 */2 * * *"
}
