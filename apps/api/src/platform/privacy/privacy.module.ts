import { type DynamicModule, type InjectionToken, Module, type ModuleMetadata } from "@nestjs/common";
import { DataExportController } from "./data-export.controller.js";
import { PERSONAL_DATA_SOURCES, type PersonalDataSource } from "./personal-data-source.js";

export interface PrivacyOptions {
  /** Módulos que exportan las fuentes (la composición ocurre en app.module.ts). */
  readonly imports?: ModuleMetadata["imports"];
  /** Tokens de una fuente o de una lista de fuentes, sin ModuleRef.get(). */
  readonly sources: readonly InjectionToken[];
}

@Module({})
export class PrivacyModule {
  static forRoot(options: PrivacyOptions): DynamicModule {
    return {
      module: PrivacyModule,
      imports: options.imports ?? [],
      controllers: [DataExportController],
      providers: [
        {
          provide: PERSONAL_DATA_SOURCES,
          inject: [...options.sources],
          useFactory: (...sources: (PersonalDataSource | PersonalDataSource[])[]) => {
            const all = sources.flat();
            const sections = all.map((s) => s.section);
            if (new Set(sections).size !== sections.length) throw new Error(`Secciones de exportación repetidas: ${sections.join(", ")}`);
            return all;
          },
        },
      ],
    };
  }
}
