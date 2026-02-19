export interface Preset {
    name: string;
    testPattern: "spec" | "test";
    buildCommand: string;
    jestEnv: "node" | "jsdom";
    extraJestDeps: string[];
    coverageIgnore: string[];
    ciExtraSteps: string[];
    testFileIgnorePatterns: RegExp[];
}

export const PRESETS: Record<string, Preset> = {
    nest: {
        name: "NestJS + Prisma",
        testPattern: "spec",
        buildCommand: "nest build",
        jestEnv: "node",
        extraJestDeps: [],
        coverageIgnore: [
            "!src/**/*.module.ts",
            "!src/**/*.dto.ts",
            "!src/**/*.entity.ts",
            "!src/**/*.enum.ts",
            "!src/**/*.interface.ts",
            "!src/main.ts",
            "!src/**/index.ts",
            "!src/prisma/**",
            "!src/generated/**",
        ],
        ciExtraSteps: [
            `      - name: Generate Prisma Client
        run: npx prisma generate`,
        ],
        testFileIgnorePatterns: [
            /\.module\.ts$/,
            /\.dto\.ts$/,
            /\.entity\.ts$/,
            /\.enum\.ts$/,
            /\.interface\.ts$/,
            /main\.ts$/,
            /index\.ts$/,
        ],
    },

    next: {
        name: "Next.js",
        testPattern: "test",
        buildCommand: "next build",
        jestEnv: "jsdom",
        extraJestDeps: ["@testing-library/react", "@testing-library/jest-dom", "jest-environment-jsdom"],
        coverageIgnore: [
            "!src/app/**/layout.tsx",
            "!src/app/**/loading.tsx",
            "!src/app/**/error.tsx",
            "!src/app/**/not-found.tsx",
            "!src/**/index.ts",
            "!src/middleware.ts",
        ],
        ciExtraSteps: [],
        testFileIgnorePatterns: [
            /layout\.tsx?$/,
            /loading\.tsx?$/,
            /error\.tsx?$/,
            /not-found\.tsx?$/,
            /middleware\.ts$/,
            /index\.ts$/,
        ],
    },

    expo: {
        name: "Expo (React Native)",
        testPattern: "test",
        buildCommand: "expo export",
        jestEnv: "jsdom",
        extraJestDeps: ["@testing-library/react-native", "jest-expo"],
        coverageIgnore: [
            "!src/**/index.ts",
            "!src/**/_layout.tsx",
            "!src/**/+not-found.tsx",
            "!app/**/_layout.tsx",
            "!app/**/+not-found.tsx",
        ],
        ciExtraSteps: [],
        testFileIgnorePatterns: [
            /_layout\.tsx?$/,
            /\+not-found\.tsx?$/,
            /index\.ts$/,
        ],
    },
};

export function getPreset(name: string): Preset {
    const preset = PRESETS[name];
    if (!preset) {
        const available = Object.keys(PRESETS).join(", ");
        throw new Error(`Preset "${name}" não encontrado. Disponíveis: ${available}`);
    }
    return preset;
}

export function getDefaultPreset(): Preset {
    return {
        name: "Genérico",
        testPattern: "test",
        buildCommand: "tsc",
        jestEnv: "node",
        extraJestDeps: [],
        coverageIgnore: [
            "!src/**/*.module.ts",
            "!src/main.ts",
            "!src/**/index.ts",
        ],
        ciExtraSteps: [],
        testFileIgnorePatterns: [
            /\.module\.ts$/,
            /main\.ts$/,
            /index\.ts$/,
        ],
    };
}
