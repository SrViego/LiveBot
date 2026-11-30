{
  description = "LiveBot — dev shell (Node 22)";

  # Mesmo nixpkgs do sistema (nixos channel rev 8623c4c20aa4ca2f5fb81510d2944066c3fb0d96).
  inputs.nixpkgs.url = "path:/nix/store/2g1ydkkflg5kl8hb1f8js0s0p9v4gl53-source";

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
