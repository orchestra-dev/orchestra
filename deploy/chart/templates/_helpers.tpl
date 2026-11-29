{{- define "orchestra.labels" -}}
app.kubernetes.io/name: orchestra
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
helm.sh/chart: {{ .Chart.Name }}-{{ .Chart.Version }}
{{- end }}

{{- define "orchestra.selector" -}}
app.kubernetes.io/name: orchestra
app.kubernetes.io/instance: {{ .root.Release.Name }}
app.kubernetes.io/component: {{ .component }}
{{- end }}

{{- define "orchestra.image" -}}
{{ .repository }}@{{ .digest }}
{{- end }}

{{- define "orchestra.podLabels" -}}
{{ include "orchestra.selector" . }}
{{- with .root.Values.workloadIdentity.podLabels }}
{{ toYaml . }}
{{- end }}
{{- end }}

{{- define "orchestra.podSecurity" -}}
serviceAccountName: {{ .Release.Name }}
automountServiceAccountToken: false
securityContext:
  runAsNonRoot: true
  seccompProfile:
    type: RuntimeDefault
{{- end }}

{{- define "orchestra.containerSecurity" -}}
securityContext:
  allowPrivilegeEscalation: false
  readOnlyRootFilesystem: true
  capabilities:
    drop: [ALL]
{{- end }}

{{- /* The API and the worker read the deployment configuration from one file, and a Kubernetes secret store from an existing Secret. */}}
{{- define "orchestra.workload" -}}
{{- $component := .component -}}
{{- $root := .root -}}
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{ $root.Release.Name }}-{{ $component }}
  labels:
    {{- include "orchestra.labels" $root | nindent 4 }}
    app.kubernetes.io/component: {{ $component }}
spec:
  replicas: {{ (index $root.Values $component).replicas }}
  selector:
    matchLabels:
      {{- include "orchestra.selector" . | nindent 6 }}
  template:
    metadata:
      labels:
        {{- include "orchestra.podLabels" . | nindent 8 }}
      annotations:
        checksum/configuration: {{ toJson $root.Values.configuration | sha256sum }}
    spec:
      {{- include "orchestra.podSecurity" $root | nindent 6 }}
      containers:
        - name: {{ $component }}
          image: {{ include "orchestra.image" (index $root.Values.images $component) | quote }}
          {{- include "orchestra.containerSecurity" $root | nindent 10 }}
          env:
            - name: ORCHESTRA_CONFIGURATION
              value: /etc/orchestra/configuration.json
          {{- if eq $component "api" }}
          ports:
            - name: http
              containerPort: {{ $root.Values.api.port }}
          readinessProbe:
            httpGet:
              path: {{ $root.Values.api.healthPath }}
              port: http
          {{- end }}
          volumeMounts:
            - name: tmp
              mountPath: /tmp
            - name: configuration
              mountPath: /etc/orchestra
              readOnly: true
            {{- if eq $root.Values.configuration.secretStore.provider "kubernetes" }}
            - name: secrets
              mountPath: /var/run/orchestra/secrets
              readOnly: true
            {{- end }}
      volumes:
        - name: tmp
          emptyDir: {}
        - name: configuration
          configMap:
            name: {{ $root.Release.Name }}-configuration
        {{- if eq $root.Values.configuration.secretStore.provider "kubernetes" }}
        - name: secrets
          secret:
            secretName: {{ $root.Values.configuration.secretStore.kubernetes.secretName }}
        {{- end }}
{{- end }}
