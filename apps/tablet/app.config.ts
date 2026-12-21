import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ConfigContext, ExpoConfig } from 'expo/config';
import {
  AndroidConfig,
  withAndroidManifest,
  withDangerousMod,
  withGradleProperties,
  withProjectBuildGradle,
} from 'expo/config-plugins';

type ServicosGoogle = {
  project_info?: { project_id?: string };
  client?: {
    client_info?: { android_client_info?: { package_name?: string } };
    oauth_client?: { client_id?: string; client_type?: number }[];
  }[];
};

export default ({ config }: ConfigContext): ExpoConfig => {
  const emulador = process.env.EXPO_PUBLIC_FIREBASE_EMULATOR !== 'false';
  const googleServicesFile = emulador
    ? './google-services.demo.json'
    : (process.env.FONEMA_GOOGLE_SERVICES_JSON ?? './google-services.json');
  let googleWebClientId: string | undefined;
  if (!emulador) {
    let servicos: ServicosGoogle;
    try {
      servicos = JSON.parse(
        readFileSync(resolve(__dirname, googleServicesFile), 'utf8').replace(/^\uFEFF/, ''),
      ) as ServicosGoogle;
    } catch {
      throw new Error(
        'Forneça o google-services.json do Fonema em apps/tablet ou por FONEMA_GOOGLE_SERVICES_JSON.',
      );
    }
    const cliente = servicos.client?.find(
      (item) => item.client_info?.android_client_info?.package_name === config.android?.package,
    );
    googleWebClientId = cliente?.oauth_client?.find((oauth) => oauth.client_type === 3)?.client_id;
    if (
      !servicos.project_info?.project_id ||
      servicos.project_info.project_id.startsWith('demo-')
    ) {
      throw new Error('O google-services.json precisa pertencer a um projeto Firebase real.');
    }
    if (!googleWebClientId?.endsWith('.apps.googleusercontent.com')) {
      throw new Error(
        'Ative o provedor Google e baixe o google-services.json atualizado para br.com.fonema.app.',
      );
    }
  }
  const manifest = withAndroidManifest(
    {
      ...config,
      name: config.name ?? 'Fonema',
      slug: config.slug ?? 'fonema',
      android: { ...config.android, googleServicesFile },
      extra: { ...config.extra, googleWebClientId },
    },
    (mod) => {
      const application = mod.modResults.manifest.application?.[0];
      if (application) {
        application.$['android:usesCleartextTraffic'] = emulador ? 'true' : 'false';
        application.$['android:allowBackup'] = 'false';
        application.$['android:fullBackupContent'] = 'false';
        application.$['android:dataExtractionRules'] = '@xml/fonema_extraction_rules';
      }
      // Android 16 respeita o modo retrato em tablets quando esta atividade usa a compatibilidade.
      const atividade = AndroidConfig.Manifest.getMainActivityOrThrow(mod.modResults) as ReturnType<
        typeof AndroidConfig.Manifest.getMainActivityOrThrow
      > & {
        property?: { $: { 'android:name': string; 'android:value': string } }[];
      };
      const propriedade = 'android.window.PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY';
      atividade.property = [
        ...(atividade.property ?? []).filter((item) => item.$['android:name'] !== propriedade),
        { $: { 'android:name': propriedade, 'android:value': 'true' } },
      ];
      return mod;
    },
  );
  const protegido = withDangerousMod(manifest, [
    'android',
    (mod) => {
      const xml = resolve(mod.modRequest.platformProjectRoot, 'app/src/main/res/xml');
      mkdirSync(xml, { recursive: true });
      const dominios = [
        'root',
        'file',
        'database',
        'sharedpref',
        'external',
        'device_root',
        'device_file',
        'device_database',
        'device_sharedpref',
      ];
      const exclusoes = dominios.map((d) => `<exclude domain="${d}" path="." />`).join('\n');
      writeFileSync(
        resolve(xml, 'fonema_extraction_rules.xml'),
        `<data-extraction-rules>
  <cloud-backup>${exclusoes}</cloud-backup>
  <device-transfer>${exclusoes}</device-transfer>
</data-extraction-rules>`,
      );
      return mod;
    },
  ]);
  const android = withProjectBuildGradle(protegido, (mod) => {
    // O Firebase Auth 24.0.1 ainda publica metadados para o compilador Kotlin 2.1 do Expo SDK 57.
    const authSdk = "resolutionStrategy.force 'com.google.firebase:firebase-auth:24.0.1'";
    if (
      mod.modResults.language !== 'groovy' ||
      !mod.modResults.contents.includes('allprojects {')
    ) {
      throw new Error('Não foi possível configurar o SDK Android do Firebase.');
    }
    if (!mod.modResults.contents.includes(authSdk)) {
      mod.modResults.contents = mod.modResults.contents.replace(
        'allprojects {',
        `allprojects {\n  configurations.configureEach {\n    ${authSdk}\n  }`,
      );
    }
    return mod;
  });
  return withGradleProperties(android, (mod) => {
    const key = 'org.gradle.jvmargs';
    mod.modResults = mod.modResults.filter(
      (entry) => entry.type !== 'property' || entry.key !== key,
    );
    mod.modResults.push({
      type: 'property',
      key,
      value: '-Xmx3072m -XX:MaxMetaspaceSize=1536m -Dfile.encoding=UTF-8',
    });
    return mod;
  });
};
