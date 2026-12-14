import js from '@eslint/js'
import globals from 'globals'
import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'

// no-restricted-syntax options are replaced (not merged) by later config blocks,
// so the systems block below must repeat this entry.
const noBareStore = {
  selector: "CallExpression[callee.name='useGameStore'][arguments.length=0]",
  message: 'useGameStore() without a selector subscribes to the whole store. Pass a selector (wrap object/array selectors in useShallow).',
}

export default tseslint.config(
  // Ignore build output and config files
  { ignores: ['dist', 'scripts/archive/**'] },

  // TypeScript source files
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [
      ...tseslint.configs.recommended,
    ],
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      // Spread the react-hooks recommended rules
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': 'warn',
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_', destructuredArrayIgnorePattern: '^_' }],
      // Prevent @ts-nocheck from hiding duplicate declarations from tsc (see #114, #117).
      '@typescript-eslint/ban-ts-comment': ['error', {
        'ts-nocheck': true,
        'ts-ignore': true,
        'ts-expect-error': 'allow-with-description',
        'ts-check': false,
        minimumDescriptionLength: 10,
      }],
      '@typescript-eslint/no-redeclare': 'error',
    },
  },

  // AudioWorklet processor + Node build scripts (plain JS/ESM).
  {
    files: ['src/**/*.js', 'scripts/**/*.mjs'],
    extends: [js.configs.recommended],
    languageOptions: {
      globals: { ...globals.node, ...globals.browser },
    },
    rules: {
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['src/systems/audio/worklet/**/*.js'],
    languageOptions: {
      sourceType: 'script',
      globals: { AudioWorkletProcessor: 'readonly', registerProcessor: 'readonly', sampleRate: 'readonly', currentTime: 'readonly', currentFrame: 'readonly' },
    },
  },

  // Whole-store subscription re-renders on every write anywhere (see #231).
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/systems/**'],
    rules: {
      'no-restricted-syntax': ['error', noBareStore],
    },
  },

  {
    files: ['src/systems/**/*.{ts,tsx}'],
    ignores: ['src/systems/**/__tests__/**'],
    rules: {
      'no-restricted-syntax': ['error', noBareStore, {
        selector: "CallExpression[callee.object.name='Math'][callee.property.name='random']",
        message: 'Use getSim().rng / simRandom() instead of Math.random() (see docs/systems/DETERMINISM.md).',
      }, {
        selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
        message: 'Use getSim().simTime / simNowMs() instead of Date.now() in sim systems.',
      }, {
        selector: "CallExpression[callee.object.name='performance'][callee.property.name='now']",
        message: 'Use getSim().simTime / simNowMs() instead of performance.now() in sim systems.',
      }],
    },
  },

  // rapier 2.2 applies undefined-valued props and crashes on late-mounted bodies (PR #273).
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        paths: [{
          name: '@react-three/rapier',
          importNames: ['RigidBody'],
          message: '@react-three/rapier applies undefined props (PR #273); import RigidBody from src/scenes/physics/SafeRigidBody instead.',
        }],
      }],
    },
  },
  {
    files: ['src/scenes/physics/SafeRigidBody.tsx'],
    rules: { 'no-restricted-imports': 'off' },
  },
)
