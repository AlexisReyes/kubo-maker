import { Global, Module } from "@nestjs/common";
import { LocalObjectStorage } from "./local-storage.service";
import { OBJECT_STORAGE } from "./storage.port";

@Global()
@Module({
  providers: [
    LocalObjectStorage,
    {
      provide: OBJECT_STORAGE,
      useExisting: LocalObjectStorage,
    },
  ],
  exports: [OBJECT_STORAGE, LocalObjectStorage],
})
export class StorageModule {}
