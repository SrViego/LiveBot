{
  description = "LiveBot — dev shell (Node 22)";

  # Mesmo canal do sistema (nixos-staging usa github:nixos/nixpkgs/nixos-unstable).
  # URL portável: não depende de um caminho do /nix/store local.
  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs = { self, nixpkgs }:
    let
      system = "x86_64-linux";
      pkgs = nixpkgs.legacyPackages.${system};
      node = pkgs.nodejs_22;
    in
    assert pkgs.lib.versionAtLeast node.version "22.14.0";
    {
      devShells.${system}.default = pkgs.mkShell {
        packages = [ node ];
      };
    };
}
