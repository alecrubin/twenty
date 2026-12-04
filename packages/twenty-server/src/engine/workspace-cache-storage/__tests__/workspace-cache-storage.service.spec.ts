import { Test, type TestingModule } from '@nestjs/testing';

import { CacheStorageNamespace } from 'src/engine/core-modules/cache-storage/types/cache-storage-namespace.enum';
import { WorkspaceCacheStorageService } from 'src/engine/workspace-cache-storage/workspace-cache-storage.service';

const WORKSPACE_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const APPLICATION_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

describe('WorkspaceCacheStorageService', () => {
  let service: WorkspaceCacheStorageService;
  let store: Map<string, unknown>;
  let cacheStorageService: {
    get: jest.Mock;
    set: jest.Mock;
    del: jest.Mock;
    flushByPattern: jest.Mock;
  };

  beforeEach(async () => {
    store = new Map();
    cacheStorageService = {
      get: jest.fn(async (key: string) => store.get(key)),
      set: jest.fn(async (key: string, value: unknown) => {
        store.set(key, value);
      }),
      del: jest.fn(),
      flushByPattern: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WorkspaceCacheStorageService,
        {
          provide: CacheStorageNamespace.EngineWorkspace,
          useValue: cacheStorageService,
        },
      ],
    }).compile();

    service = module.get(WorkspaceCacheStorageService);
  });

  describe('GraphQL type defs', () => {
    it('should keep a single entry per workspace when the metadata hash changes', async () => {
      await service.setGraphQLTypeDefs({
        workspaceId: WORKSPACE_ID,
        metadataCacheHash: 'hash-1',
        typeDefs: 'sdl-1',
      });
      await service.setGraphQLTypeDefs({
        workspaceId: WORKSPACE_ID,
        metadataCacheHash: 'hash-2',
        typeDefs: 'sdl-2',
      });
      await service.setGraphQLTypeDefs({
        workspaceId: WORKSPACE_ID,
        metadataCacheHash: 'hash-3',
        typeDefs: 'sdl-3',
      });

      expect(store.size).toBe(1);
      expect(
        await service.getGraphQLTypeDefs({
          workspaceId: WORKSPACE_ID,
          metadataCacheHash: 'hash-3',
        }),
      ).toBe('sdl-3');
    });

    it('should miss when the cached entry was built from another hash', async () => {
      await service.setGraphQLTypeDefs({
        workspaceId: WORKSPACE_ID,
        metadataCacheHash: 'hash-1',
        typeDefs: 'sdl-1',
      });

      expect(
        await service.getGraphQLTypeDefs({
          workspaceId: WORKSPACE_ID,
          metadataCacheHash: 'hash-2',
        }),
      ).toBeUndefined();
    });

    it('should keep application-scoped entries separate from the workspace entry', async () => {
      await service.setGraphQLTypeDefs({
        workspaceId: WORKSPACE_ID,
        metadataCacheHash: 'hash-1',
        typeDefs: 'workspace-sdl',
      });
      await service.setGraphQLTypeDefs({
        workspaceId: WORKSPACE_ID,
        metadataCacheHash: 'hash-1',
        typeDefs: 'application-sdl',
        applicationId: APPLICATION_ID,
      });
      await service.setGraphQLTypeDefs({
        workspaceId: WORKSPACE_ID,
        metadataCacheHash: 'hash-2',
        typeDefs: 'application-sdl-2',
        applicationId: APPLICATION_ID,
      });

      expect(store.size).toBe(2);
      expect(
        await service.getGraphQLTypeDefs({
          workspaceId: WORKSPACE_ID,
          metadataCacheHash: 'hash-1',
        }),
      ).toBe('workspace-sdl');
      expect(
        await service.getGraphQLTypeDefs({
          workspaceId: WORKSPACE_ID,
          metadataCacheHash: 'hash-2',
          applicationId: APPLICATION_ID,
        }),
      ).toBe('application-sdl-2');
    });
  });

  describe('flush', () => {
    it('should remove workspace and application-scoped type defs', async () => {
      await service.flush(WORKSPACE_ID);

      expect(cacheStorageService.del).toHaveBeenCalledWith(
        `graphql:type-defs:${WORKSPACE_ID}`,
      );
      expect(cacheStorageService.flushByPattern).toHaveBeenCalledWith(
        `graphql:type-defs:${WORKSPACE_ID}:*`,
      );
    });
  });
});
