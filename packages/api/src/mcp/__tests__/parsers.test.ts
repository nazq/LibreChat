import { formatToolContent } from '../parsers';
import type * as t from '../types';

describe('formatToolContent', () => {
  describe('unrecognized providers', () => {
    it('should return string for unrecognized provider', () => {
      const result: t.MCPToolCallResponse = {
        content: [
          { type: 'text', text: 'Hello world' },
          { type: 'text', text: 'Another text' },
        ],
      };

      const [content, artifacts] = formatToolContent(result, 'unknown' as t.Provider);
      expect(content).toBe('Hello world\n\nAnother text');
      expect(artifacts).toBeUndefined();
    });

    it('should return "(No response)" for empty content with unrecognized provider', () => {
      const result: t.MCPToolCallResponse = { content: [] };
      const [content, artifacts] = formatToolContent(result, 'unknown' as t.Provider);
      expect(content).toBe('(No response)');
      expect(artifacts).toBeUndefined();
    });

    it('should return "(No response)" for undefined result with unrecognized provider', () => {
      const result: t.MCPToolCallResponse = undefined;
      const [content, artifacts] = formatToolContent(result, 'unknown' as t.Provider);
      expect(content).toBe('(No response)');
      expect(artifacts).toBeUndefined();
    });
  });

  describe('recognized providers - content array providers', () => {
    const contentArrayProviders: t.Provider[] = ['google', 'anthropic', 'openai', 'azureopenai'];

    contentArrayProviders.forEach((provider) => {
      describe(`${provider} provider`, () => {
        it('should format text content as content array', () => {
          const result: t.MCPToolCallResponse = {
            content: [
              { type: 'text', text: 'First text' },
              { type: 'text', text: 'Second text' },
            ],
          };

          const [content, artifacts] = formatToolContent(result, provider);
          expect(content).toEqual([{ type: 'text', text: 'First text\n\nSecond text' }]);
          expect(artifacts).toBeUndefined();
        });

        it('should separate text blocks when images are present', () => {
          const result: t.MCPToolCallResponse = {
            content: [
              { type: 'text', text: 'Before image' },
              { type: 'image', data: 'base64data', mimeType: 'image/png' },
              { type: 'text', text: 'After image' },
            ],
          };

          const [content, artifacts] = formatToolContent(result, provider);
          expect(content).toEqual([
            { type: 'text', text: 'Before image' },
            { type: 'text', text: 'After image' },
          ]);
          expect(artifacts).toEqual({
            content: [
              {
                type: 'image_url',
                image_url: { url: 'data:image/png;base64,base64data' },
              },
            ],
          });
        });

        it('should handle empty content', () => {
          const result: t.MCPToolCallResponse = { content: [] };
          const [content, artifacts] = formatToolContent(result, provider);
          expect(content).toEqual([{ type: 'text', text: '(No response)' }]);
          expect(artifacts).toBeUndefined();
        });
      });
    });
  });

  describe('recognized providers - string providers', () => {
    const stringProviders: t.Provider[] = ['openrouter', 'xai', 'deepseek', 'ollama', 'bedrock'];

    stringProviders.forEach((provider) => {
      describe(`${provider} provider`, () => {
        it('should format content as string', () => {
          const result: t.MCPToolCallResponse = {
            content: [
              { type: 'text', text: 'First text' },
              { type: 'text', text: 'Second text' },
            ],
          };

          const [content, artifacts] = formatToolContent(result, provider);
          expect(content).toBe('First text\n\nSecond text');
          expect(artifacts).toBeUndefined();
        });

        it('should handle images with string output', () => {
          const result: t.MCPToolCallResponse = {
            content: [
              { type: 'text', text: 'Some text' },
              { type: 'image', data: 'base64data', mimeType: 'image/png' },
            ],
          };

          const [content, artifacts] = formatToolContent(result, provider);
          expect(content).toBe('Some text');
          expect(artifacts).toEqual({
            content: [
              {
                type: 'image_url',
                image_url: { url: 'data:image/png;base64,base64data' },
              },
            ],
          });
        });
      });
    });
  });

  describe('image handling', () => {
    it('should handle images with http URLs', () => {
      const result: t.MCPToolCallResponse = {
        content: [{ type: 'image', data: 'https://example.com/image.png', mimeType: 'image/png' }],
      };

      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const [_content, artifacts] = formatToolContent(result, 'openai');
      expect(artifacts).toEqual({
        content: [
          {
            type: 'image_url',
            image_url: { url: 'https://example.com/image.png' },
          },
        ],
      });
    });

    it('should handle images with base64 data', () => {
      const result: t.MCPToolCallResponse = {
        content: [{ type: 'image', data: 'iVBORw0KGgoAAAA...', mimeType: 'image/png' }],
      };

      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const [_content, artifacts] = formatToolContent(result, 'openai');
      expect(artifacts).toEqual({
        content: [
          {
            type: 'image_url',
            image_url: { url: 'data:image/png;base64,iVBORw0KGgoAAAA...' },
          },
        ],
      });
    });
  });

  describe('resource handling', () => {
    it('should handle UI resources in artifacts', () => {
      const result: t.MCPToolCallResponse = {
        content: [
          {
            type: 'resource',
            resource: {
              uri: 'ui://carousel',
              mimeType: 'application/json',
              text: '{"items": []}',
            },
          },
        ],
      };

      const [content, artifacts] = formatToolContent(result, 'openai');
      expect(Array.isArray(content)).toBe(true);
      const textContent = Array.isArray(content) ? content[0] : { text: '' };
      expect(textContent).toMatchObject({ type: 'text' });
      expect(textContent.text).toContain('UI Resource ID:');
      expect(textContent.text).toContain('UI Resource Marker: \\ui{');
      expect(textContent.text).toContain('Resource URI: ui://carousel');
      expect(textContent.text).toContain('Resource MIME Type: application/json');

      const uiResourceArtifact = artifacts?.ui_resources?.data?.[0];
      expect(uiResourceArtifact).toBeTruthy();
      expect(uiResourceArtifact).toMatchObject({
        uri: 'ui://carousel',
        mimeType: 'application/json',
        text: '{"items": []}',
      });
      expect(uiResourceArtifact?.resourceId).toEqual(expect.any(String));
    });

    it('should handle regular resources', () => {
      const result: t.MCPToolCallResponse = {
        content: [
          {
            type: 'resource',
            resource: {
              uri: 'file://document.pdf',
              mimeType: 'application/pdf',
              text: 'Document content',
            },
          },
        ],
      };

      const [content, artifacts] = formatToolContent(result, 'openai');
      expect(content).toEqual([
        {
          type: 'text',
          text:
            'Resource Text: Document content\n' +
            'Resource URI: file://document.pdf\n' +
            'Resource MIME Type: application/pdf',
        },
      ]);
      expect(artifacts).toBeUndefined();
    });

    it('should handle resources with partial data', () => {
      const result: t.MCPToolCallResponse = {
        content: [
          {
            type: 'resource',
            resource: {
              uri: 'https://example.com/resource',
              text: '',
            },
          },
        ],
      };

      const [content, artifacts] = formatToolContent(result, 'openai');
      expect(content).toEqual([
        {
          type: 'text',
          text: 'Resource URI: https://example.com/resource',
        },
      ]);
      expect(artifacts).toBeUndefined();
    });

    it('should handle mixed UI and regular resources', () => {
      const result: t.MCPToolCallResponse = {
        content: [
          { type: 'text', text: 'Some text' },
          {
            type: 'resource',
            resource: {
              uri: 'ui://button',
              mimeType: 'application/json',
              text: '{"label": "Click me"}',
            },
          },
          {
            type: 'resource',
            resource: {
              uri: 'file://data.csv',
              text: '',
            },
          },
        ],
      };

      const [content, artifacts] = formatToolContent(result, 'openai');
      expect(Array.isArray(content)).toBe(true);
      const textEntry = Array.isArray(content) ? content[0] : { text: '' };
      expect(textEntry).toMatchObject({ type: 'text' });
      expect(textEntry.text).toContain('Some text');
      expect(textEntry.text).toContain('UI Resource Marker: \\ui{');
      expect(textEntry.text).toContain('Resource URI: ui://button');
      expect(textEntry.text).toContain('Resource MIME Type: application/json');
      expect(textEntry.text).toContain('Resource URI: file://data.csv');

      const uiResource = artifacts?.ui_resources?.data?.[0];
      expect(uiResource).toMatchObject({
        uri: 'ui://button',
        mimeType: 'application/json',
        text: '{"label": "Click me"}',
      });
      expect(uiResource?.resourceId).toEqual(expect.any(String));
    });

    it('should handle both images and UI resources in artifacts', () => {
      const result: t.MCPToolCallResponse = {
        content: [
          { type: 'text', text: 'Content with multimedia' },
          { type: 'image', data: 'base64imagedata', mimeType: 'image/png' },
          {
            type: 'resource',
            resource: {
              uri: 'ui://graph',
              mimeType: 'application/json',
              text: '{"type": "line"}',
            },
          },
        ],
      };

      const [content, artifacts] = formatToolContent(result, 'openai');
      expect(Array.isArray(content)).toBe(true);
      if (Array.isArray(content)) {
        expect(content[0]).toMatchObject({ type: 'text', text: 'Content with multimedia' });
        expect(content[1].type).toBe('text');
        expect(content[1].text).toContain('UI Resource Marker: \\ui{');
        expect(content[1].text).toContain('Resource URI: ui://graph');
        expect(content[1].text).toContain('Resource MIME Type: application/json');
      }
      expect(artifacts).toEqual({
        content: [
          {
            type: 'image_url',
            image_url: { url: 'data:image/png;base64,base64imagedata' },
          },
        ],
        ui_resources: {
          data: [
            {
              uri: 'ui://graph',
              mimeType: 'application/json',
              text: '{"type": "line"}',
              resourceId: expect.any(String),
            },
          ],
        },
      });
    });
  });

  describe('MCP Apps (toolUiMeta) handling', () => {
    it('should create mcp_app artifact when toolUiMeta.resourceUri is set with ui:// resources', () => {
      const result: t.MCPToolCallResponse = {
        content: [
          {
            type: 'resource',
            resource: {
              uri: 'ui://button',
              mimeType: 'application/json',
              text: '{"label": "Click"}',
            },
          },
        ],
      };

      const toolUiMeta = { resourceUri: 'ui://button/app.html' };
      const [content, artifacts] = formatToolContent(result, 'anthropic', toolUiMeta, 'test-server');

      expect(artifacts?.mcp_app).toBeTruthy();
      expect(artifacts?.mcp_app).toMatchObject({
        resourceUri: 'ui://button/app.html',
        serverName: 'test-server',
      });
      expect(artifacts?.mcp_app?.data).toHaveLength(1);
      expect(artifacts?.mcp_app?.data[0]).toMatchObject({
        uri: 'ui://button',
        resourceId: expect.any(String),
      });
      // Should NOT also produce ui_resources
      expect(artifacts?.ui_resources).toBeUndefined();
      // Text should include marker instructions
      expect(Array.isArray(content)).toBe(true);
      if (Array.isArray(content)) {
        expect(content[0].text).toContain('UI Resource Marker');
      }
    });

    it('should create mcp_app artifact when toolUiMeta.resourceUri is set even with text-only result', () => {
      const result: t.MCPToolCallResponse = {
        content: [{ type: 'text', text: 'Button UI ready. Click to test.' }],
      };

      const toolUiMeta = { resourceUri: 'ui://button/app.html' };
      const [content, artifacts] = formatToolContent(result, 'anthropic', toolUiMeta, 'test-server');

      expect(artifacts?.mcp_app).toBeTruthy();
      expect(artifacts?.mcp_app).toMatchObject({
        resourceUri: 'ui://button/app.html',
        serverName: 'test-server',
        data: [],
      });
      // Should NOT produce ui_resources
      expect(artifacts?.ui_resources).toBeUndefined();
      // Content should still contain the text
      expect(Array.isArray(content)).toBe(true);
      if (Array.isArray(content)) {
        expect(content[0]).toMatchObject({ type: 'text', text: 'Button UI ready. Click to test.' });
      }
    });

    it('should create mcp_app artifact with csp and permissions from toolUiMeta', () => {
      const result: t.MCPToolCallResponse = {
        content: [{ type: 'text', text: 'App ready' }],
      };

      const toolUiMeta = {
        resourceUri: 'ui://form/app.html',
        csp: { connectDomains: ['api.example.com'] },
        permissions: { camera: {} },
      };
      const [, artifacts] = formatToolContent(result, 'openai', toolUiMeta, 'my-server');

      expect(artifacts?.mcp_app).toMatchObject({
        resourceUri: 'ui://form/app.html',
        serverName: 'my-server',
        csp: { connectDomains: ['api.example.com'] },
        permissions: { camera: {} },
        data: [],
      });
    });

    it('should fall back to ui_resources when toolUiMeta is not provided but ui:// resources exist', () => {
      const result: t.MCPToolCallResponse = {
        content: [
          {
            type: 'resource',
            resource: {
              uri: 'ui://legacy-widget',
              mimeType: 'application/json',
              text: '{}',
            },
          },
        ],
      };

      // No toolUiMeta — legacy MCP-UI path
      const [, artifacts] = formatToolContent(result, 'anthropic');

      expect(artifacts?.ui_resources).toBeTruthy();
      expect(artifacts?.ui_resources?.data).toHaveLength(1);
      expect(artifacts?.ui_resources?.data[0]).toMatchObject({
        uri: 'ui://legacy-widget',
        resourceId: expect.any(String),
      });
      // Should NOT produce mcp_app
      expect(artifacts?.mcp_app).toBeUndefined();
    });

    it('should not create any UI artifact when no toolUiMeta and no ui:// resources', () => {
      const result: t.MCPToolCallResponse = {
        content: [{ type: 'text', text: 'Plain tool output' }],
      };

      const [, artifacts] = formatToolContent(result, 'anthropic');

      expect(artifacts).toBeUndefined();
    });

    it('should use empty string for serverName when not provided with toolUiMeta', () => {
      const result: t.MCPToolCallResponse = {
        content: [{ type: 'text', text: 'Output' }],
      };

      const toolUiMeta = { resourceUri: 'ui://app/main.html' };
      // No serverName argument
      const [, artifacts] = formatToolContent(result, 'openai', toolUiMeta);

      expect(artifacts?.mcp_app?.serverName).toBe('');
    });
  });

  describe('unknown content types', () => {
    it('should stringify unknown content types', () => {
      const result: t.MCPToolCallResponse = {
        content: [
          { type: 'text', text: 'Normal text' },
          { type: 'unknown', data: 'some data' } as unknown as t.ToolContentPart,
        ],
      };

      const [content, artifacts] = formatToolContent(result, 'openai');
      expect(content).toEqual([
        {
          type: 'text',
          text: 'Normal text\n\n' + JSON.stringify({ type: 'unknown', data: 'some data' }, null, 2),
        },
      ]);
      expect(artifacts).toBeUndefined();
    });
  });

  describe('complex scenarios', () => {
    it('should handle mixed content with all types', () => {
      const result: t.MCPToolCallResponse = {
        content: [
          { type: 'text', text: 'Introduction' },
          { type: 'image', data: 'image1.png', mimeType: 'image/png' },
          { type: 'text', text: 'Middle section' },
          {
            type: 'resource',
            resource: {
              uri: 'ui://chart',
              mimeType: 'application/json',
              text: '{"type": "bar"}',
            },
          },
          {
            type: 'resource',
            resource: {
              uri: 'https://api.example.com/data',
              text: '',
            },
          },
          { type: 'image', data: 'https://example.com/image2.jpg', mimeType: 'image/jpeg' },
          { type: 'text', text: 'Conclusion' },
        ],
      };

      const [content, artifacts] = formatToolContent(result, 'anthropic');
      expect(Array.isArray(content)).toBe(true);
      if (Array.isArray(content)) {
        expect(content[0]).toEqual({ type: 'text', text: 'Introduction' });
        expect(content[1].type).toBe('text');
        expect(content[1].text).toContain('Middle section');
        expect(content[1].text).toContain('UI Resource ID:');
        expect(content[1].text).toContain('UI Resource Marker: \\ui{');
        expect(content[1].text).toContain('Resource URI: ui://chart');
        expect(content[1].text).toContain('Resource MIME Type: application/json');
        expect(content[1].text).toContain('Resource URI: https://api.example.com/data');
        expect(content[2].type).toBe('text');
        expect(content[2].text).toContain('Conclusion');
        expect(content[2].text).toContain('UI Resource Markers Available:');
      }
      expect(artifacts).toMatchObject({
        content: [
          {
            type: 'image_url',
            image_url: { url: 'data:image/png;base64,image1.png' },
          },
          {
            type: 'image_url',
            image_url: { url: 'https://example.com/image2.jpg' },
          },
        ],
        ui_resources: {
          data: [
            {
              uri: 'ui://chart',
              mimeType: 'application/json',
              text: '{"type": "bar"}',
              resourceId: expect.any(String),
            },
          ],
        },
      });
    });

    it('should handle error responses gracefully', () => {
      const result: t.MCPToolCallResponse = {
        content: [{ type: 'text', text: 'Error occurred' }],
        isError: true,
      };

      const [content, artifacts] = formatToolContent(result, 'openai');
      expect(content).toEqual([{ type: 'text', text: 'Error occurred' }]);
      expect(artifacts).toBeUndefined();
    });

    it('should handle metadata in responses', () => {
      const result: t.MCPToolCallResponse = {
        _meta: { timestamp: Date.now(), source: 'test' },
        content: [{ type: 'text', text: 'Response with metadata' }],
      };

      const [content, artifacts] = formatToolContent(result, 'google');
      expect(content).toEqual([{ type: 'text', text: 'Response with metadata' }]);
      expect(artifacts).toBeUndefined();
    });
  });
});
