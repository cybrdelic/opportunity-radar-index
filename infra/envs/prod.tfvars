environment    = "prod"
aws_region     = "us-west-2"
namespace      = "opportunity-radar-prod"
image_tag      = "1.0.0"
min_replicas   = 2
max_replicas   = 8
crawl_schedule = "0 */2 * * *"
