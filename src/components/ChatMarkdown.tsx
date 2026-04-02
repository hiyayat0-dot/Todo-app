import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

interface ChatMarkdownProps {
  content: string
}

export function ChatMarkdown({ content }: ChatMarkdownProps) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        // Headings
        h1: ({ children }) => <h1 className="mb-2 text-base font-bold">{children}</h1>,
        h2: ({ children }) => <h2 className="mb-1.5 text-sm font-bold">{children}</h2>,
        h3: ({ children }) => <h3 className="mb-1 text-sm font-semibold">{children}</h3>,

        // Paragraphs — tight spacing for chat
        p: ({ children }) => <p className="mb-1.5 last:mb-0">{children}</p>,

        // Bold & italic
        strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
        em: ({ children }) => <em className="italic">{children}</em>,

        // Lists
        ul: ({ children }) => <ul className="mb-1.5 ml-4 list-disc space-y-0.5 last:mb-0">{children}</ul>,
        ol: ({ children }) => <ol className="mb-1.5 ml-4 list-decimal space-y-0.5 last:mb-0">{children}</ol>,
        li: ({ children }) => <li className="text-sm">{children}</li>,

        // Inline code
        code: ({ children, className }) => {
          const isBlock = className?.includes('language-')
          if (isBlock) {
            return (
              <code className="block overflow-x-auto rounded bg-gray-900 px-2.5 py-2 text-xs text-gray-100 dark:bg-gray-950">
                {children}
              </code>
            )
          }
          return (
            <code className="rounded bg-gray-200 px-1 py-0.5 text-xs font-mono dark:bg-gray-700">
              {children}
            </code>
          )
        },

        // Code blocks
        pre: ({ children }) => <pre className="mb-1.5 last:mb-0">{children}</pre>,

        // Links
        a: ({ href, children }) => (
          <a href={href} target="_blank" rel="noopener noreferrer" className="text-red-500 underline hover:text-red-600 dark:text-red-400">
            {children}
          </a>
        ),

        // Blockquotes
        blockquote: ({ children }) => (
          <blockquote className="mb-1.5 border-l-2 border-gray-300 pl-2.5 text-gray-500 italic dark:border-gray-600 dark:text-gray-400 last:mb-0">
            {children}
          </blockquote>
        ),

        // Horizontal rule
        hr: () => <hr className="my-2 border-gray-200 dark:border-gray-700" />,

        // Tables
        table: ({ children }) => (
          <div className="mb-1.5 overflow-x-auto last:mb-0">
            <table className="w-full text-xs">{children}</table>
          </div>
        ),
        th: ({ children }) => (
          <th className="border border-gray-300 bg-gray-100 px-2 py-1 text-left font-semibold dark:border-gray-600 dark:bg-gray-800">
            {children}
          </th>
        ),
        td: ({ children }) => (
          <td className="border border-gray-300 px-2 py-1 dark:border-gray-600">{children}</td>
        ),
      }}
    >
      {content}
    </ReactMarkdown>
  )
}
