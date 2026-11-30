{{- define "mise.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "mise.fullname" -}}
{{- if .Values.fullnameOverride -}}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{- $name := default .Chart.Name .Values.nameOverride -}}
{{- if contains $name .Release.Name -}}
{{- .Release.Name | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" -}}
{{- end -}}
{{- end -}}
{{- end -}}

{{- define "mise.labels" -}}
helm.sh/chart: {{ printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" }}
{{ include "mise.selectorLabels" . }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end -}}

{{- define "mise.selectorLabels" -}}
app.kubernetes.io/name: {{ include "mise.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end -}}

{{- define "mise.serviceAccountName" -}}
{{- if .Values.serviceAccount.create -}}
{{- default (include "mise.fullname" .) .Values.serviceAccount.name -}}
{{- else -}}
{{- default "default" .Values.serviceAccount.name -}}
{{- end -}}
{{- end -}}

{{- define "mise.image" -}}
{{- printf "%s:%s" .Values.image.repository (.Values.image.tag | default .Chart.AppVersion) -}}
{{- end -}}

{{- define "mise.postgresql.fullname" -}}
{{- printf "%s-postgresql" (include "mise.fullname" .) | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{/* Secret + key holding the database password (builtin or external). */}}
{{- define "mise.db.passwordSecret" -}}
{{- if eq .Values.postgresql.mode "builtin" -}}
{{- .Values.postgresql.builtin.auth.existingSecret | default (include "mise.postgresql.fullname" .) -}}
{{- else -}}
{{- .Values.postgresql.external.existingSecret | default (printf "%s-db" (include "mise.fullname" .)) -}}
{{- end -}}
{{- end -}}

{{- define "mise.db.passwordKey" -}}
{{- if eq .Values.postgresql.mode "builtin" -}}
{{- if .Values.postgresql.builtin.auth.existingSecret -}}{{ .Values.postgresql.builtin.auth.secretKey }}{{- else -}}password{{- end -}}
{{- else -}}
{{- if .Values.postgresql.external.existingSecret -}}{{ .Values.postgresql.external.passwordKey }}{{- else -}}password{{- end -}}
{{- end -}}
{{- end -}}

{{/* Database connection environment for app and migration job. */}}
{{- define "mise.db.env" -}}
{{- $pg := .Values.postgresql -}}
{{- if eq $pg.mode "builtin" }}
- name: DATABASE_HOST
  value: {{ include "mise.postgresql.fullname" . | quote }}
- name: DATABASE_PORT
  value: "5432"
- name: DATABASE_NAME
  value: {{ $pg.builtin.auth.database | quote }}
- name: DATABASE_USER
  value: {{ $pg.builtin.auth.username | quote }}
- name: DATABASE_PASSWORD
  valueFrom:
    secretKeyRef:
      name: {{ include "mise.db.passwordSecret" . }}
      key: {{ include "mise.db.passwordKey" . }}
- name: DATABASE_SSLMODE
  value: disable
{{- else if $pg.external.urlKey }}
- name: DATABASE_URL
  valueFrom:
    secretKeyRef:
      name: {{ $pg.external.existingSecret }}
      key: {{ $pg.external.urlKey }}
{{- else }}
- name: DATABASE_HOST
  value: {{ $pg.external.host | quote }}
- name: DATABASE_PORT
  value: {{ $pg.external.port | quote }}
- name: DATABASE_NAME
  value: {{ $pg.external.database | quote }}
- name: DATABASE_USER
  value: {{ $pg.external.username | quote }}
- name: DATABASE_PASSWORD
  valueFrom:
    secretKeyRef:
      name: {{ include "mise.db.passwordSecret" . }}
      key: {{ include "mise.db.passwordKey" . }}
- name: DATABASE_SSLMODE
  value: {{ $pg.external.sslMode | quote }}
{{- end }}
{{- if and (eq $pg.mode "external") $pg.external.migrationUrlKey }}
- name: DATABASE_MIGRATION_URL
  valueFrom:
    secretKeyRef:
      name: {{ $pg.external.existingSecret }}
      key: {{ $pg.external.migrationUrlKey }}
{{- end }}
{{- end -}}

{{/* true when media lives on a volume that only one pod can mount. */}}
{{- define "mise.media.singleWriter" -}}
{{- $p := .Values.storage.local.persistence -}}
{{- if and (eq .Values.storage.type "local") $p.enabled (ne $p.accessMode "ReadWriteMany") -}}
true
{{- else -}}
false
{{- end -}}
{{- end -}}

{{/* S3 credentials from an existing or the chart-managed secret. */}}
{{- define "mise.s3.env" -}}
{{- if eq .Values.storage.type "s3" -}}
{{- $s3 := .Values.storage.s3 -}}
{{- $secret := $s3.existingSecret | default (printf "%s-s3" (include "mise.fullname" .)) -}}
- name: MISE_S3_ACCESS_KEY_ID
  valueFrom:
    secretKeyRef:
      name: {{ $secret }}
      key: {{ ternary $s3.accessKeyIdKey "access-key-id" (ne $s3.existingSecret "") }}
- name: MISE_S3_SECRET_ACCESS_KEY
  valueFrom:
    secretKeyRef:
      name: {{ $secret }}
      key: {{ ternary $s3.secretAccessKeyKey "secret-access-key" (ne $s3.existingSecret "") }}
{{- end -}}
{{- end -}}

{{/* Public URL: explicit mise.publicUrl, else derived from the ingress host. */}}
{{- define "mise.publicUrl" -}}
{{- $ing := .Values.ingress -}}
{{- if .Values.mise.publicUrl -}}
{{- .Values.mise.publicUrl -}}
{{- else if and $ing.enabled $ing.host -}}
{{- $tls := or $ing.tlsSecretName (gt (len $ing.tls) 0) -}}
{{- printf "%s://%s" (ternary "https" "http" (not (not $tls))) $ing.host -}}
{{- end -}}
{{- end -}}

{{/* First configured ingress host (for NOTES). */}}
{{- define "mise.ingressHost" -}}
{{- if .Values.ingress.host -}}
{{- .Values.ingress.host -}}
{{- else if .Values.ingress.hosts -}}
{{- (index .Values.ingress.hosts 0).host -}}
{{- end -}}
{{- end -}}

{{- define "mise.valkey.fullname" -}}
{{- printf "%s-valkey" (include "mise.fullname" .) | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{/* Valkey connection environment (empty when valkey.mode=none). */}}
{{- define "mise.valkey.env" -}}
{{- $v := .Values.valkey -}}
{{- if eq $v.mode "builtin" }}
- name: MISE_VALKEY_HOST
  value: {{ include "mise.valkey.fullname" . | quote }}
- name: MISE_VALKEY_PORT
  value: "6379"
- name: MISE_VALKEY_PASSWORD
  valueFrom:
    secretKeyRef:
      name: {{ $v.builtin.auth.existingSecret | default (include "mise.valkey.fullname" .) }}
      key: {{ ternary $v.builtin.auth.secretKey "password" (ne $v.builtin.auth.existingSecret "") }}
{{- else if eq $v.mode "external" }}
- name: MISE_VALKEY_HOST
  value: {{ $v.external.host | quote }}
- name: MISE_VALKEY_PORT
  value: {{ $v.external.port | quote }}
- name: MISE_VALKEY_TLS
  value: {{ $v.external.tls | quote }}
- name: MISE_VALKEY_DB
  value: {{ $v.external.db | quote }}
{{- with $v.external.username }}
- name: MISE_VALKEY_USERNAME
  value: {{ . | quote }}
{{- end }}
{{- if or $v.external.existingSecret $v.external.password }}
- name: MISE_VALKEY_PASSWORD
  valueFrom:
    secretKeyRef:
      name: {{ $v.external.existingSecret | default (printf "%s-valkey" (include "mise.fullname" .)) }}
      key: {{ ternary $v.external.passwordKey "password" (ne $v.external.existingSecret "") }}
{{- end }}
{{- end }}
{{- end -}}

{{/* OIDC client secret from an existing or the chart-managed secret. */}}
{{- define "mise.oidc.env" -}}
{{- $oidc := .Values.mise.auth.oidc -}}
{{- if and $oidc.enabled (or $oidc.existingSecret $oidc.clientSecret) }}
- name: MISE_OIDC_CLIENT_SECRET
  valueFrom:
    secretKeyRef:
      name: {{ $oidc.existingSecret | default (printf "%s-oidc" (include "mise.fullname" .)) }}
      key: {{ ternary $oidc.secretKey "client-secret" (ne $oidc.existingSecret "") }}
{{- end }}
{{- end -}}
