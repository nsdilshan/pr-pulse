use reqwest::Client;
use serde_json::{json, Value};
use std::time::Duration;

use crate::models::{ChannelPrRef, ChannelProviderKind, ChannelSendResult};

pub trait ChannelProvider {
    fn build_payload(&self, message: &str, prs: &[ChannelPrRef]) -> Value;
}

pub struct MsTeamsProvider;
pub struct SlackProvider;
pub struct DiscordProvider;
pub struct GenericWebhookProvider;

impl ChannelProvider for MsTeamsProvider {
    fn build_payload(&self, message: &str, _prs: &[ChannelPrRef]) -> Value {
        // Message already includes {{pr_list}}; do not append PR rows/buttons again
        // or Teams shows duplicated links.
        json!({
            "type": "message",
            "attachments": [{
                "contentType": "application/vnd.microsoft.card.adaptive",
                "contentUrl": null,
                "content": {
                    "$schema": "http://adaptivecards.io/schemas/adaptive-card.json",
                    "type": "AdaptiveCard",
                    "version": "1.4",
                    "body": [{
                        "type": "TextBlock",
                        "text": message,
                        "wrap": true
                    }]
                }
            }]
        })
    }
}

impl ChannelProvider for SlackProvider {
    fn build_payload(&self, message: &str, _prs: &[ChannelPrRef]) -> Value {
        json!({ "text": message })
    }
}

impl ChannelProvider for DiscordProvider {
    fn build_payload(&self, message: &str, _prs: &[ChannelPrRef]) -> Value {
        // Discord webhook content is capped at 2000 characters.
        let content = if message.chars().count() > 2000 {
            let truncated: String = message.chars().take(1997).collect();
            format!("{truncated}...")
        } else {
            message.to_string()
        };
        json!({ "content": content })
    }
}

impl ChannelProvider for GenericWebhookProvider {
    fn build_payload(&self, message: &str, prs: &[ChannelPrRef]) -> Value {
        json!({
            "text": message,
            "prs": prs
        })
    }
}

pub fn build_payload(provider: &ChannelProviderKind, message: &str, prs: &[ChannelPrRef]) -> Value {
    match provider {
        ChannelProviderKind::MsTeams => MsTeamsProvider.build_payload(message, prs),
        ChannelProviderKind::Slack => SlackProvider.build_payload(message, prs),
        ChannelProviderKind::Discord => DiscordProvider.build_payload(message, prs),
        ChannelProviderKind::Generic => GenericWebhookProvider.build_payload(message, prs),
    }
}

fn http_client() -> Result<Client, String> {
    Client::builder()
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {e}"))
}

pub async fn post_webhook(
    provider: &ChannelProviderKind,
    webhook_url: &str,
    message: &str,
    prs: &[ChannelPrRef],
) -> ChannelSendResult {
    let url = webhook_url.trim();
    if url.is_empty() {
        return ChannelSendResult {
            ok: false,
            error: Some("Webhook URL is empty.".to_string()),
        };
    }

    let payload = build_payload(provider, message, prs);
    let client = match http_client() {
        Ok(c) => c,
        Err(e) => {
            return ChannelSendResult {
                ok: false,
                error: Some(e),
            };
        }
    };

    match client.post(url).json(&payload).send().await {
        Ok(resp) => {
            let status = resp.status();
            if status.is_success() {
                ChannelSendResult {
                    ok: true,
                    error: None,
                }
            } else {
                let body = resp.text().await.unwrap_or_default();
                let detail = if body.trim().is_empty() {
                    format!("Webhook returned HTTP {status}")
                } else {
                    format!(
                        "Webhook returned HTTP {status}: {}",
                        body.chars().take(200).collect::<String>()
                    )
                };
                ChannelSendResult {
                    ok: false,
                    error: Some(detail),
                }
            }
        }
        Err(err) => ChannelSendResult {
            ok: false,
            error: Some(format!("Failed to reach webhook: {err}")),
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_prs() -> Vec<ChannelPrRef> {
        vec![ChannelPrRef {
            title: "Fix login bug".to_string(),
            number: 42,
            repo_full_name: "acme/app".to_string(),
            url: "https://github.com/acme/app/pull/42".to_string(),
            author_login: "alice".to_string(),
        }]
    }

    #[test]
    fn teams_payload_is_adaptive_card() {
        let payload = build_payload(
            &ChannelProviderKind::MsTeams,
            "Please review\n- [acme/app #42: Fix](https://example.com)",
            &sample_prs(),
        );
        assert_eq!(payload["type"], "message");
        assert_eq!(
            payload["attachments"][0]["contentType"],
            "application/vnd.microsoft.card.adaptive"
        );
        let content = &payload["attachments"][0]["content"];
        assert_eq!(content["type"], "AdaptiveCard");
        // Message body only — no duplicated PR rows or action buttons.
        assert_eq!(content["body"].as_array().map(|a| a.len()), Some(1));
        assert!(content.get("actions").is_none());
        assert_eq!(
            content["body"][0]["text"],
            "Please review\n- [acme/app #42: Fix](https://example.com)"
        );
    }

    #[test]
    fn slack_payload_uses_text() {
        let payload = build_payload(&ChannelProviderKind::Slack, "hello", &sample_prs());
        assert_eq!(payload["text"], "hello");
    }

    #[test]
    fn discord_payload_uses_content() {
        let payload = build_payload(&ChannelProviderKind::Discord, "hello", &sample_prs());
        assert_eq!(payload["content"], "hello");
    }

    #[test]
    fn discord_truncates_long_content() {
        let long = "x".repeat(2100);
        let payload = build_payload(&ChannelProviderKind::Discord, &long, &[]);
        let content = payload["content"].as_str().unwrap();
        assert!(content.chars().count() <= 2000);
        assert!(content.ends_with("..."));
    }

    #[test]
    fn generic_payload_includes_prs() {
        let prs = sample_prs();
        let payload = build_payload(&ChannelProviderKind::Generic, "review pls", &prs);
        assert_eq!(payload["text"], "review pls");
        assert_eq!(payload["prs"][0]["number"], 42);
        assert_eq!(payload["prs"][0]["repoFullName"], "acme/app");
    }
}
