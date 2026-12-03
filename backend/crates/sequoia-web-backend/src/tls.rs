//! TLS settings for outbound HTTPS.
//!
//! The provider is aws-lc-rs, built with rustls's `prefer-post-quantum`
//! feature, so every handshake offers the hybrid group X25519MLKEM768 first.
//! When the server picks it (TLS 1.3 only), traffic recorded today stays safe
//! from a later break of X25519. A server may still pick a classical group.
//! ring has no ML-KEM, so it is not compiled in.
//!
//! Clients take this config explicitly instead of a process-wide default
//! provider, so nothing depends on start-up order. sqlx picks the same
//! provider itself through its `tls-rustls-aws-lc-rs` feature.

use std::sync::Arc;

use anyhow::Context;

/// Client config for reqwest: webpki roots, TLS 1.2 and 1.3, HTTP/1.1.
pub fn client_config() -> anyhow::Result<rustls::ClientConfig> {
    let provider = Arc::new(rustls::crypto::aws_lc_rs::default_provider());
    let roots = rustls::RootCertStore::from_iter(webpki_roots::TLS_SERVER_ROOTS.iter().cloned());
    let mut config = rustls::ClientConfig::builder_with_provider(provider)
        .with_safe_default_protocol_versions()
        .context("TLS provider supports no safe protocol version")?
        .with_root_certificates(roots)
        .with_no_client_auth();
    // reqwest sets ALPN only on configs it builds itself.
    config.alpn_protocols = vec![b"http/1.1".to_vec()];
    Ok(config)
}

#[cfg(test)]
mod tests {
    use rustls::NamedGroup;

    #[test]
    fn offers_x25519mlkem768_first() -> anyhow::Result<()> {
        let config = super::client_config()?;
        let groups: Vec<NamedGroup> = config
            .crypto_provider()
            .kx_groups
            .iter()
            .map(|group| group.name())
            .collect();
        assert_eq!(
            groups.first(),
            Some(&NamedGroup::X25519MLKEM768),
            "key exchange groups in offer order: {groups:?}"
        );
        Ok(())
    }
}
