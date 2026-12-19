# syntax=docker/dockerfile:1
FROM node:22-alpine

LABEL org.opencontainers.image.title="eaa-wcag-action" \
      org.opencontainers.image.description="Zero-dependency WCAG 2.2 AA, EU EAA, EU AI Act Art. 50 & Google Consent Mode v2 storefront scanner" \
      org.opencontainers.image.url="https://eaafixpack.com/" \
      org.opencontainers.image.documentation="https://eaafixpack.com/" \
      org.opencontainers.image.source="https://github.com/limbslayer5/eaa-wcag-action" \
      org.opencontainers.image.vendor="EAA Fix Pack" \
      org.opencontainers.image.licenses="MIT"

WORKDIR /app

COPY package.json LICENSE README.md ./
COPY bin/ ./bin/
COPY src/ ./src/

USER node

ENTRYPOINT ["node", "/app/bin/eaa-wcag-check.mjs"]
CMD ["--help"]
