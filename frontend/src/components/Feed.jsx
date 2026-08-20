import { useEffect, useState, useCallback } from "react";
import { api } from "@/lib/api";
import { Card, Btn, Input, Textarea } from "@/components/ModuleShell";
import { Heart, MessageCircle, Newspaper, Target, Cake, Send } from "lucide-react";

const TYPE_META = {
  noticia: { label: "Notícia", icon: Newspaper, color: "#2C75B9" },
  meta: { label: "Meta", icon: Target, color: "#20B486" },
  aniversario: { label: "Aniversário", icon: Cake, color: "#7257C7" },
};

function Composer({ onPost }) {
  const [form, setForm] = useState({ type: "noticia", title: "", content: "", image_url: "" });
  const [saving, setSaving] = useState(false);
  const submit = async () => {
    if (!form.title.trim()) return;
    setSaving(true);
    try {
      const { data } = await api.post("/feed", form);
      onPost(data.post);
      setForm({ type: "noticia", title: "", content: "", image_url: "" });
    } finally {
      setSaving(false);
    }
  };
  return (
    <Card className="mb-6" >
      <div className="flex gap-2 mb-3" data-testid="feed-type-selector">
        {Object.entries(TYPE_META).map(([k, m]) => (
          <button
            key={k}
            data-testid={`post-type-${k}`}
            onClick={() => setForm({ ...form, type: k })}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium border ${
              form.type === k ? "text-white border-transparent" : "text-[#667085] border-slate-200"
            }`}
            style={form.type === k ? { backgroundColor: m.color } : {}}
          >
            <m.icon className="h-4 w-4" /> {m.label}
          </button>
        ))}
      </div>
      <Input
        data-testid="post-title"
        placeholder="Título da publicação"
        value={form.title}
        onChange={(e) => setForm({ ...form, title: e.target.value })}
        className="mb-2"
      />
      <Textarea
        data-testid="post-content"
        rows={3}
        placeholder="Escreva algo para a equipe..."
        value={form.content}
        onChange={(e) => setForm({ ...form, content: e.target.value })}
        className="mb-2"
      />
      <Input
        data-testid="post-image"
        placeholder="URL de imagem (opcional)"
        value={form.image_url}
        onChange={(e) => setForm({ ...form, image_url: e.target.value })}
        className="mb-3"
      />
      <div className="flex justify-end">
        <Btn data-testid="post-submit" onClick={submit} disabled={saving} variant="purple">
          <Send className="h-4 w-4" /> Publicar
        </Btn>
      </div>
    </Card>
  );
}

function PostCard({ post }) {
  const [liked, setLiked] = useState(post.liked_by_me);
  const [likeCount, setLikeCount] = useState(post.like_count ?? (post.likes?.length || 0));
  const [comments, setComments] = useState(post.comments || []);
  const [text, setText] = useState("");
  const meta = TYPE_META[post.type] || TYPE_META.noticia;

  const toggleLike = async () => {
    const { data } = await api.post(`/feed/${post.id}/like`);
    setLiked(data.liked);
    setLikeCount(data.like_count);
  };
  const addComment = async () => {
    if (!text.trim()) return;
    const { data } = await api.post(`/feed/${post.id}/comment`, { text });
    setComments([...comments, data.comment]);
    setText("");
  };

  return (
    <Card className="mb-4" >
      <div className="flex items-center gap-2 mb-2">
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold text-white"
          style={{ backgroundColor: meta.color }}
        >
          <meta.icon className="h-3.5 w-3.5" /> {meta.label}
        </span>
        <span className="text-xs text-[#667085]">{post.author_name}</span>
      </div>
      <h3 className="font-display font-bold text-[#173B67] text-lg">{post.title}</h3>
      {post.content && <p className="mt-1 text-sm text-[#263238] whitespace-pre-wrap">{post.content}</p>}
      {post.image_url && (
        <img src={post.image_url} alt="" className="mt-3 rounded-xl max-h-72 w-full object-cover" />
      )}
      <div className="mt-3 flex items-center gap-4 border-t border-slate-100 pt-3">
        <button
          data-testid={`like-${post.id}`}
          onClick={toggleLike}
          className={`inline-flex items-center gap-1.5 text-sm font-medium ${liked ? "text-[#E9826E]" : "text-[#667085]"}`}
        >
          <Heart className={`h-4 w-4 ${liked ? "fill-current" : ""}`} /> {likeCount}
        </button>
        <span className="inline-flex items-center gap-1.5 text-sm text-[#667085]">
          <MessageCircle className="h-4 w-4" /> {comments.length}
        </span>
      </div>
      {comments.length > 0 && (
        <div className="mt-3 space-y-2">
          {comments.map((c) => (
            <div key={c.id} className="text-sm">
              <span className="font-semibold text-[#173B67]">{c.author_name}</span>{" "}
              <span className="text-[#263238]">{c.text}</span>
            </div>
          ))}
        </div>
      )}
      <div className="mt-3 flex gap-2">
        <Input
          data-testid={`comment-input-${post.id}`}
          placeholder="Comentar..."
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addComment()}
        />
        <Btn data-testid={`comment-submit-${post.id}`} onClick={addComment} variant="ghost">
          Enviar
        </Btn>
      </div>
    </Card>
  );
}

export default function Feed({ canPost }) {
  const [posts, setPosts] = useState([]);
  const load = useCallback(() => api.get("/feed").then((r) => setPosts(r.data.posts)), []);
  useEffect(() => { load(); }, [load]);
  return (
    <div className="max-w-2xl" data-testid="feed">
      {canPost && <Composer onPost={(p) => setPosts([{ ...p, like_count: 0, comments: [] }, ...posts])} />}
      {posts.length === 0 && <p className="text-sm text-[#667085]">Nenhuma publicação ainda.</p>}
      {posts.map((p) => <PostCard key={p.id} post={p} />)}
    </div>
  );
}
