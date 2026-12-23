class StarterMill < Formula
  desc "Phrase hooks and project skills for Claude Code, Codex and Gemini CLI"
  homepage "https://pypi.org/project/starter-mill/"
  url "https://files.pythonhosted.org/packages/source/s/starter-mill/starter_mill-__VERSION__.tar.gz"
  sha256 "__SHA256__"
  license "Apache-2.0"

  depends_on "node"

  def install
    libexec.install Dir["src/starter_mill/js/*"]
    # opt_libexec stays the same across upgrades, so installed agent hooks keep working.
    (bin/"starter-mill").write <<~SH
      #!/bin/sh
      export STARTER_MILL_TOOLKIT="#{opt_libexec}"
      exec "#{formula_opt_bin("node")}/node" "#{opt_libexec}/starter-mill.mjs" "$@"
    SH
    (bin/"starter-mill").chmod 0755
  end

  test do
    assert_match version.to_s, shell_output("#{bin}/starter-mill --version")
    system bin/"starter-mill", "install", "--yes", "--home", testpath
    system bin/"starter-mill", "doctor", "--home", testpath
  end
end
